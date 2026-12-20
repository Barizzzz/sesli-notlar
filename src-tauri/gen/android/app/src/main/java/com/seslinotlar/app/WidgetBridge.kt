package com.seslinotlar.app

import android.content.Context
import android.webkit.JavascriptInterface
import org.json.JSONObject

/**
 * Widget verisi köprüsü. JavaScript, widget'ta gösterilecek notların kısa
 * kopyasını `update()` ile yazar; widget'tan gelen tik/yeni not isteklerini
 * `consumePendingActions()` ile alır.
 */
class WidgetBridge(private val context: Context) {
  @JavascriptInterface
  fun update(json: String) {
    // JS'in yazdığı kopya, widget'ta yapılmış ama henüz uygulamaya
    // işlenmemiş tikleri ezmesin: bekleyen tikleri bu kopyaya da uygula.
    val merged = try {
      val obj = JSONObject(json)
      WidgetStore.applyPendingToggles(context, obj)
      obj.toString()
    } catch (_: Exception) {
      json
    }
    WidgetStore.saveSnapshot(context, merged)
    WidgetStore.saveHubUrlFromSnapshot(context, merged)
    WidgetStore.updateAllWidgets(context)
    WidgetSync.ensurePeriodicWork(context)
  }

  @JavascriptInterface
  fun consumePendingActions(): String = WidgetStore.consumeActions(context)
}
