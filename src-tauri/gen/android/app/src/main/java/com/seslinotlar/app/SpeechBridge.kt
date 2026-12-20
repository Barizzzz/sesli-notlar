package com.seslinotlar.app

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject

/**
 * WebView'da Web Speech API yok. Bu cihazlarda arka planda çalışan SpeechRecognizer
 * servisi mikrofondan ses alamıyor; bu yüzden güvenilir yol Google'ın ön planda
 * çalışan ses girişi ekranını (RecognizerIntent) açmak.
 *
 * Akış: start() → Google ekranı açılır → kullanıcı konuşur → sonuç JSON olarak
 * JavaScript'e iletilir. Kesintisiz dikte için JS tarafı "Devam" ile yeni tur açar.
 */
class SpeechBridge(
  private val activity: MainActivity,
  private val webView: WebView,
) {
  companion object {
    const val TAG = "SpeechBridge"
  }

  private var language = "tr-TR"
  private var active = false

  private fun emit(type: String, extra: JSONObject? = null) {
    val payload = JSONObject().put("type", type)
    if (extra != null) {
      val keys = extra.keys()
      while (keys.hasNext()) {
        val key = keys.next()
        payload.put(key, extra.get(key))
      }
    }
    val json = JSONObject.quote(payload.toString())
    webView.post {
      webView.evaluateJavascript(
        "window.__androidSpeech && window.__androidSpeech._emit($json);",
        null,
      )
    }
  }

  private fun recognitionIntent(): Intent =
    Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
      putExtra(RecognizerIntent.EXTRA_PROMPT, "Konuşun, bitince notunuz oluşacak")
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
    }

  // ---- JavaScript'e açık API ----

  @JavascriptInterface
  fun isAvailable(): Boolean =
    activity.packageManager.resolveActivity(
      recognitionIntent(),
      android.content.pm.PackageManager.MATCH_DEFAULT_ONLY,
    ) != null

  @JavascriptInterface
  fun start(lang: String) {
    Log.i(TAG, "start($lang)")
    if (lang.isNotBlank()) language = lang
    if (active) return
    active = true

    activity.runOnUiThread {
      try {
        emit("start")
        activity.launchActivityForResult(recognitionIntent()) { result ->
          handleResult(result)
        }
      } catch (err: Exception) {
        active = false
        emit("error", JSONObject().put("code", "start-failed").put("message", err.message ?: "Açılamadı"))
        emit("end")
      }
    }
  }

  private fun handleResult(result: androidx.activity.result.ActivityResult?) {
    if (!active) return
    active = false
    Log.i(TAG, "handleResult: code=${result?.resultCode}")

    val results = result?.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
    val text = results?.firstOrNull()?.trim().orEmpty()

    if (text.isNotEmpty()) {
      emit("result", JSONObject().put("text", text).put("confidence", 0.0))
    } else if (result?.resultCode != Activity.RESULT_OK) {
      // Kullanıcı ekranı geri tuşuyla kapattı.
      emit("error", JSONObject().put("code", "cancelled").put("message", "Konuşma algılanamadı."))
    }
    emit("end")
  }

  @JavascriptInterface
  fun stop() {
    Log.i(TAG, "stop()")
    if (active) {
      active = false
      emit("end")
    }
  }

  @JavascriptInterface
  fun abort() {
    Log.i(TAG, "abort()")
    active = false
    emit("end")
  }

  @JavascriptInterface
  fun setLanguage(lang: String) {
    if (lang.isNotBlank()) language = lang
  }

  fun destroy() {
    active = false
  }
}
