package com.seslinotlar.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/**
 * Android ana ekran widget'ı.
 *
 * WebView'ın IndexedDB'sini native taraf okuyamaz; bu yüzden uygulama, widget'ta
 * gösterilecek notların kısa bir kopyasını SharedPreferences'a yazar. Widget'ta
 * tiklenen not ya da "yeni not" isteği sıraya alınır, uygulama açıldığında
 * JavaScript tarafı bu istekleri tüketip IndexedDB'ye uygular.
 */
object WidgetStore {
  private const val PREFS = "sesli_widget"
  private const val KEY_SNAPSHOT = "snapshot"
  private const val KEY_PENDING = "pending_actions"
  private const val KEY_HUB_URL = "hub_url"

  private fun prefs(context: Context) =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun readSnapshot(context: Context): JSONObject {
    val raw = prefs(context).getString(KEY_SNAPSHOT, null)
    if (raw != null) {
      try {
        return JSONObject(raw)
      } catch (_: Exception) {
      }
    }
    return JSONObject().put("notes", JSONArray())
  }

  fun saveSnapshot(context: Context, json: String) {
    try {
      JSONObject(json)
    } catch (_: Exception) {
      return
    }
    prefs(context).edit().putString(KEY_SNAPSHOT, json).apply()
  }

  /** JS'in gönderdiği kopyada hub adresi varsa hatırla (widget çevrimdışı da çeksin). */
  fun saveHubUrlFromSnapshot(context: Context, json: String) {
    try {
      val obj = JSONObject(json)
      if (obj.has("hubUrl")) {
        val hub = obj.optString("hubUrl", "")
        if (hub.isNotBlank()) saveHubUrl(context, hub)
      }
    } catch (_: Exception) {
    }
  }

  fun saveHubUrl(context: Context, url: String?) {
    val editor = prefs(context).edit()
    if (url.isNullOrBlank()) {
      editor.remove(KEY_HUB_URL)
    } else {
      editor.putString(KEY_HUB_URL, url.trim())
    }
    editor.apply()
  }

  fun readHubUrl(context: Context): String? = prefs(context).getString(KEY_HUB_URL, null)

  fun queueAction(context: Context, action: JSONObject) {
    val store = prefs(context)
    val pending = try {
      JSONArray(store.getString(KEY_PENDING, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
    pending.put(action)
    store.edit().putString(KEY_PENDING, pending.toString()).apply()
  }

  /** Sırada bekleyen istekleri JSON dizisi olarak döndürür ve sırayı temizler. */
  fun consumeActions(context: Context): String {
    val store = prefs(context)
    val raw = store.getString(KEY_PENDING, "[]") ?: "[]"
    store.edit().putString(KEY_PENDING, "[]").apply()
    return raw
  }

  /** Bekleyen istekleri temizlemeden okur (widget kopyasını güncellerken üzerine yazar). */
  fun peekActions(context: Context): JSONArray {
    return try {
      JSONArray(prefs(context).getString(KEY_PENDING, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
  }

  /** Widget'ta tike basıldı: kopyayı iyimser güncelle ve uygulamaya ile. */
  fun toggleNote(context: Context, noteId: String) {
    val snapshot = readSnapshot(context)
    val notes = snapshot.optJSONArray("notes") ?: JSONArray()
    var newValue = true
    val ts = System.currentTimeMillis()
    for (i in 0 until notes.length()) {
      val note = notes.optJSONObject(i) ?: continue
      if (note.optString("id") == noteId) {
        newValue = !note.optBoolean("isCompleted", false)
        note.put("isCompleted", newValue)
        note.put("updatedAt", ts)
      }
    }
    saveSnapshot(context, snapshot.toString())
    queueAction(
      context,
      JSONObject()
        .put("type", "toggle")
        .put("noteId", noteId)
        .put("isCompleted", newValue)
        .put("ts", ts),
    )
    updateAllWidgets(context)
    // Uygulama kapalıyken de tik değişikliğini masaüstü merkezine gönder.
    WidgetSync.pushPendingNow(context)
  }

  /** Bekleyen tik isteklerini kopyaya uygula (uygulama JS'i eski kopya yazmasın). */
  fun applyPendingToggles(context: Context, snapshot: JSONObject) {
    val notes = snapshot.optJSONArray("notes") ?: return
    val pending = peekActions(context)
    for (i in 0 until pending.length()) {
      val action = pending.optJSONObject(i) ?: continue
      if (action.optString("type") != "toggle") continue
      val noteId = action.optString("noteId")
      val ts = action.optLong("ts", 0L)
      for (j in 0 until notes.length()) {
        val note = notes.optJSONObject(j) ?: continue
        if (note.optString("id") == noteId && ts >= note.optLong("updatedAt", 0L)) {
          note.put("isCompleted", action.optBoolean("isCompleted", false))
          note.put("updatedAt", ts)
        }
      }
    }
  }

  /** Başarıyla merkeze gönderilen tik isteklerini sıradan çıkar. */
  fun removePendingToggles(context: Context, keys: Set<String>) {
    val store = prefs(context)
    val pending = try {
      JSONArray(store.getString(KEY_PENDING, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
    val kept = JSONArray()
    for (i in 0 until pending.length()) {
      val action = pending.optJSONObject(i) ?: continue
      val key = action.optString("noteId") + ":" + action.optLong("ts", 0L)
      if (action.optString("type") == "toggle" && keys.contains(key)) continue
      kept.put(action)
    }
    store.edit().putString(KEY_PENDING, kept.toString()).apply()
  }

  /** Widget'tan "yeni not": uygulamayı aç ve dikteyi başlat isteğini sıraya al. */
  fun openNewNote(context: Context) {
    queueAction(context, JSONObject().put("type", "record"))
    val intent = Intent(context, MainActivity::class.java).apply {
      addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_SINGLE_TOP,
      )
    }
    context.startActivity(intent)
  }

  fun updateAllWidgets(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    val smallIds = manager.getAppWidgetIds(ComponentName(context, NoteWidgetProvider::class.java))
    for (id in smallIds) {
      NoteWidgetProvider.updateWidget(context, manager, id)
    }
    val fullIds = manager.getAppWidgetIds(ComponentName(context, FullNoteWidgetProvider::class.java))
    for (id in fullIds) {
      FullNoteWidgetProvider.updateWidget(context, manager, id)
    }
  }
}

/** İki widget türünün paylaştığı çizim yardımcıları. */
object WidgetRenderer {
  const val ACTION_TOGGLE = "com.seslinotlar.app.widget.TOGGLE_NOTE"
  const val ACTION_NEW_NOTE = "com.seslinotlar.app.widget.NEW_NOTE"
  const val ACTION_OPEN = "com.seslinotlar.app.widget.OPEN"
  const val ACTION_REFRESH = "com.seslinotlar.app.widget.REFRESH"

  fun bindRefreshButton(context: Context, views: RemoteViews, buttonId: Int, requestCode: Int) {
    views.setOnClickPendingIntent(
      buttonId,
      PendingIntent.getBroadcast(
        context,
        requestCode,
        Intent(context, NoteWidgetProvider::class.java).apply { action = ACTION_REFRESH },
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      ),
    )
  }

  fun openAppIntent(context: Context, requestCode: Int): PendingIntent {
    val intent = Intent(context, MainActivity::class.java).apply {
      action = ACTION_OPEN
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    return PendingIntent.getActivity(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  fun noteBackgroundRes(color: String): Int = when (color) {
    "pink" -> R.drawable.widget_note_bg_pink
    "blue" -> R.drawable.widget_note_bg_blue
    "green" -> R.drawable.widget_note_bg_green
    "orange" -> R.drawable.widget_note_bg_orange
    "purple" -> R.drawable.widget_note_bg_purple
    else -> R.drawable.widget_note_bg_yellow
  }

  /** Not satırlarını verilen kapsayıcıya ekler; eklenen satır sayısını döndürür. */
  fun bindNotes(
    context: Context,
    views: RemoteViews,
    containerId: Int,
    maxNotes: Int,
    rowLayoutId: Int = R.layout.widget_note_row,
  ): Int {
    val snapshot = WidgetStore.readSnapshot(context)
    val notes = snapshot.optJSONArray("notes") ?: JSONArray()

    views.removeAllViews(containerId)
    val count = minOf(notes.length(), maxNotes)
    for (i in 0 until count) {
      val note = notes.optJSONObject(i) ?: continue
      val row = RemoteViews(context.packageName, rowLayoutId)
      val text = note.optString("text", "").trim()
      row.setTextViewText(R.id.widget_note_text, if (text.isEmpty()) "(Sesli not)" else text)

      val completed = note.optBoolean("isCompleted", false)
      row.setImageViewResource(
        R.id.widget_check,
        if (completed) R.drawable.ic_widget_check_done else R.drawable.ic_widget_check_empty,
      )
      // Windows'taki gibi: tamamlanan notun üstü çizilir ve soluklaşır.
      row.setInt(
        R.id.widget_note_text,
        "setPaintFlags",
        if (completed) {
          Paint.ANTI_ALIAS_FLAG or Paint.STRIKE_THRU_TEXT_FLAG
        } else {
          Paint.ANTI_ALIAS_FLAG
        },
      )
      row.setTextColor(
        R.id.widget_note_text,
        if (completed) 0xFF9A875F.toInt() else 0xFF3F3208.toInt(),
      )
      row.setInt(
        R.id.widget_row,
        "setBackgroundResource",
        noteBackgroundRes(note.optString("color")),
      )

      val noteId = note.optString("id")
      val toggleIntent = Intent(context, NoteWidgetProvider::class.java).apply {
        action = ACTION_TOGGLE
        putExtra("noteId", noteId)
      }
      row.setOnClickPendingIntent(
        R.id.widget_check,
        PendingIntent.getBroadcast(
          context,
          noteId.hashCode(),
          toggleIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        ),
      )
      row.setOnClickPendingIntent(R.id.widget_row, openAppIntent(context, 1000 + i))
      views.addView(containerId, row)
    }
    return count
  }

  fun bindNewButton(context: Context, views: RemoteViews, buttonId: Int, requestCode: Int) {
    views.setOnClickPendingIntent(
      buttonId,
      PendingIntent.getBroadcast(
        context,
        requestCode,
        Intent(context, NoteWidgetProvider::class.java).apply { action = ACTION_NEW_NOTE },
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      ),
    )
  }
}

class NoteWidgetProvider : AppWidgetProvider() {
  companion object {
    private const val MAX_NOTES = 3

    fun updateWidget(context: Context, manager: AppWidgetManager, widgetId: Int) {
      val views = RemoteViews(context.packageName, R.layout.widget_sesli_notlar)
      val count = WidgetRenderer.bindNotes(context, views, R.id.widget_notes, MAX_NOTES)

      views.setViewVisibility(
        R.id.widget_empty,
        if (count == 0) View.VISIBLE else View.GONE,
      )

      WidgetRenderer.bindNewButton(context, views, R.id.widget_new, 9001)
      WidgetRenderer.bindRefreshButton(context, views, R.id.widget_refresh, 9101)
      views.setOnClickPendingIntent(R.id.widget_title, WidgetRenderer.openAppIntent(context, 1001))

      manager.updateAppWidget(widgetId, views)
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) {
      updateWidget(context, manager, id)
    }
    WidgetSync.ensurePeriodicWork(context)
    WidgetSync.refreshNow(context)
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    manager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: android.os.Bundle,
  ) {
    super.onAppWidgetOptionsChanged(context, manager, appWidgetId, newOptions)
    updateWidget(context, manager, appWidgetId)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    when (intent.action) {
      WidgetRenderer.ACTION_TOGGLE -> {
        val noteId = intent.getStringExtra("noteId") ?: return
        WidgetStore.toggleNote(context, noteId)
      }
      WidgetRenderer.ACTION_NEW_NOTE -> WidgetStore.openNewNote(context)
      WidgetRenderer.ACTION_REFRESH -> WidgetSync.refreshNow(context)
    }
  }
}

/** Tam sayfa boyutunda, daha çok notu gösteren widget. */
class FullNoteWidgetProvider : AppWidgetProvider() {
  companion object {
    private const val MAX_NOTES = 12

    fun updateWidget(context: Context, manager: AppWidgetManager, widgetId: Int) {
      val views = RemoteViews(context.packageName, R.layout.widget_sesli_notlar_full)
      // Widget'ın yüksekliğine göre kaç notun sığacağını hesapla; tam sayfa
      // boyutunda daha çok not görünür.
      val options = manager.getAppWidgetOptions(widgetId)
      val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 400)
      // Satır yüksekliği küçültüldü (~44dp): ekrana daha çok not sığar.
      val fitCount = ((heightDp - 110) / 44).coerceIn(3, MAX_NOTES)
      val count = WidgetRenderer.bindNotes(
        context,
        views,
        R.id.widget_full_notes,
        fitCount,
        R.layout.widget_note_row_full,
      )

      views.setViewVisibility(
        R.id.widget_full_empty,
        if (count == 0) View.VISIBLE else View.GONE,
      )

      WidgetRenderer.bindNewButton(context, views, R.id.widget_full_new, 9002)
      WidgetRenderer.bindRefreshButton(context, views, R.id.widget_full_refresh, 9102)
      views.setOnClickPendingIntent(
        R.id.widget_full_title,
        WidgetRenderer.openAppIntent(context, 1002),
      )

      manager.updateAppWidget(widgetId, views)
    }
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    manager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: android.os.Bundle,
  ) {
    super.onAppWidgetOptionsChanged(context, manager, appWidgetId, newOptions)
    updateWidget(context, manager, appWidgetId)
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) {
      updateWidget(context, manager, id)
    }
    WidgetSync.ensurePeriodicWork(context)
    WidgetSync.refreshNow(context)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    when (intent.action) {
      WidgetRenderer.ACTION_TOGGLE -> {
        val noteId = intent.getStringExtra("noteId") ?: return
        WidgetStore.toggleNote(context, noteId)
      }
      WidgetRenderer.ACTION_NEW_NOTE -> WidgetStore.openNewNote(context)
      WidgetRenderer.ACTION_REFRESH -> WidgetSync.refreshNow(context)
    }
  }
}
