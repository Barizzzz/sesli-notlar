package com.seslinotlar.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Widget'ın uygulama kapalıyken de masaüstü merkezinden notları çekmesini ve
 * widget'ta yapılan tikleri merkeze göndermesini sağlar.
 *
 * JavaScript tarafı notları değiştirdikçe kısa kopyayı ve merkez adresini
 * SharedPreferences'a yazar. Buradaki alarm, periyodik olarak merkeze gidip
 * listeyi tazeler; widget böylece uygulama açılmadan da güncel kalır.
 *
 * Widget'ta tike basıldığında tik hemen kuyruğa alınır ve uygulama açılmasını
 * beklemeden merkeze gönderilir. Gönderim başarısız olursa kuyrukta kalır ve
 * uygulama açıldığında JavaScript tarafı işler.
 */
object WidgetSync {
  private const val ACTION_REFRESH = "com.seslinotlar.app.widget.REFRESH"
  private const val REFRESH_INTERVAL_MS = 10 * 60 * 1000L
  private const val REQUEST_CODE = 9100
  private const val CONNECT_TIMEOUT_MS = 4000
  private const val READ_TIMEOUT_MS = 4000
  private const val WORK_NAME = "widget_refresh"

  /**
   * MIUI, uygulama süreci kapalıyken alarm yayınlarıyla süreci başlatmayı
   * engelleyebiliyor ("process is not permitted to auto start"). Bu yüzden
   * alarmın yanı sıra sistem işi (JobScheduler/WorkManager) ile 15 dakikada
   * bir tazeleme planlanır; bu yol daha güvenilir.
   */
  fun ensurePeriodicWork(context: Context) {
    try {
      val request = PeriodicWorkRequestBuilder<WidgetRefreshWorker>(15, TimeUnit.MINUTES)
        .setConstraints(
          Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build(),
        )
        .build()
      WorkManager.getInstance(context).enqueueUniquePeriodicWork(
        WORK_NAME,
        ExistingPeriodicWorkPolicy.KEEP,
        request,
      )
    } catch (_: Exception) {
    }
  }

  fun scheduleNext(context: Context) {
    val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val intent = Intent(context, NoteWidgetProvider::class.java).apply { action = ACTION_REFRESH }
    val pending = PendingIntent.getBroadcast(
      context,
      REQUEST_CODE,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    try {
      manager.setAndAllowWhileIdle(
        AlarmManager.ELAPSED_REALTIME_WAKEUP,
        SystemClock.elapsedRealtime() + REFRESH_INTERVAL_MS,
        pending,
      )
    } catch (_: Exception) {
    }
  }

  /**
   * Widget kopyasını uygulama beklemeden merkezle birleştir (senkron çalışır).
   *
   * - Merkezden taze listeyi alır.
   * - Widget'ta yapılmış ve henüz merkeze ulaşmamış tikleri, merkezdeki not
   *   onlardan daha yeni değilse uygular; daha yeni bir veri varsa eski tik
   *   düşürülür (son işlem kazanır).
   * - Uygulanan tikleri merkeze POST eder; başarılı olursa kuyruktan çıkarır.
   */
  fun refreshBlocking(context: Context): Boolean {
    return try {
      val hubUrl = WidgetStore.readHubUrl(context)?.trimEnd('/') ?: return false
      if (hubUrl.isBlank()) return false
      val remote = fetch(hubUrl) ?: return false
      val remoteNotes = remote.optJSONArray("notes") ?: JSONArray()
      val remoteTombstones = remote.optJSONArray("tombstones") ?: JSONArray()
      val pending = WidgetStore.peekActions(context)

      val appliedKeys = mutableSetOf<String>()
      val droppedKeys = mutableSetOf<String>()
      var appliedAny = false

      for (i in 0 until pending.length()) {
        val action = pending.optJSONObject(i) ?: continue
        if (action.optString("type") != "toggle") continue
        val noteId = action.optString("noteId")
        val ts = action.optLong("ts", 0L)
        val key = "$noteId:$ts"
        var found = false
        var applied = false
        for (j in 0 until remoteNotes.length()) {
          val note = remoteNotes.optJSONObject(j) ?: continue
          if (note.optString("id") != noteId) continue
          found = true
          val remoteTs = note.optLong("updatedAt", 0L)
          // Tik, merkezdeki nottan daha eskiyse merkezdeki (daha yeni) veri kazanır.
          if (ts > 0L && ts >= remoteTs) {
            note.put("isCompleted", action.optBoolean("isCompleted", false))
            note.put("updatedAt", ts)
            applied = true
          }
          break
        }
        if (applied) {
          appliedKeys.add(key)
          appliedAny = true
        } else {
          // Uygulanamayan istek: not merkezde yok, merkezdeki veri daha yeni
          // ya da zaman damgası olmayan eski bir istek. Kuyrukta bırakma;
          // aksi halde sonraki yenilemelerde taze veriyi yine ezerdi.
          droppedKeys.add(key)
        }
      }

      var pushOk = true
      if (appliedAny) {
        val payload = JSONObject()
          .put("notes", remoteNotes)
          .put("tombstones", remoteTombstones)
          .put("exportedAt", System.currentTimeMillis())
        pushOk = post(hubUrl, payload.toString())
      }

      val merged = JSONObject()
        .put("notes", remoteNotes)
        .put("hubUrl", hubUrl)
      WidgetStore.saveSnapshot(context, merged.toString())

      val removable = mutableSetOf<String>()
      removable.addAll(droppedKeys)
      if (pushOk) removable.addAll(appliedKeys)
      if (removable.isNotEmpty()) WidgetStore.removePendingToggles(context, removable)

      WidgetStore.updateAllWidgets(context)
      true
    } catch (_: Exception) {
      false
    }
  }

  /** Widget kopyasını uygulama beklemeden merkezle birleştir. */
  fun refreshNow(context: Context) {
    // Ağ işlemi ana iş parçacığında yapılamaz.
    Thread {
      refreshBlocking(context)
      scheduleNext(context)
    }.start()
  }

  /** Widget'ta yapılan tikleri hemen merkeze gönder. */
  fun pushPendingNow(context: Context) {
    Thread {
      refreshBlocking(context)
      scheduleNext(context)
    }.start()
  }

  private fun fetch(hubUrl: String): JSONObject? {
    var connection: HttpURLConnection? = null
    return try {
      connection = (URL("$hubUrl/api/snapshot").openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
      }
      if (connection.responseCode != 200) return null
      val body = connection.inputStream.bufferedReader().use { it.readText() }
      JSONObject(body)
    } catch (_: Exception) {
      null
    } finally {
      connection?.disconnect()
    }
  }

  private fun post(hubUrl: String, body: String): Boolean {
    var connection: HttpURLConnection? = null
    return try {
      connection = (URL("$hubUrl/api/snapshot").openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        doOutput = true
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
        setRequestProperty("Content-Type", "application/json")
      }
      connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
      connection.responseCode in 200..299
    } catch (_: Exception) {
      false
    } finally {
      connection?.disconnect()
    }
  }
}
