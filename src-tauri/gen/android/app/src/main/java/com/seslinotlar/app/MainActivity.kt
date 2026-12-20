package com.seslinotlar.app

import android.os.Bundle
import android.util.Log
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var speechBridge: SpeechBridge? = null
  private var webViewRef: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    Log.i(SpeechBridge.TAG, "onWebViewCreate: attaching bridge")
    val bridge = SpeechBridge(this, webView)
    speechBridge = bridge
    webViewRef = webView
    webView.addJavascriptInterface(bridge, "AndroidSpeech")
    webView.addJavascriptInterface(WidgetBridge(applicationContext), "AndroidWidget")
  }

  override fun onResume() {
    super.onResume()
    // Widget'tan bekleyen tik / yeni not istekleri varsa JavaScript tarafına haber ver.
    webViewRef?.evaluateJavascript(
      "window.__widgetActionsReady && window.__widgetActionsReady();",
      null,
    )
  }

  override fun onDestroy() {
    speechBridge?.destroy()
    speechBridge = null
    webViewRef = null
    super.onDestroy()
  }

  fun requestSystemPermission(permissions: Array<String>, callback: (Boolean) -> Unit) {
    requestPermissions(permissions) { granted -> callback(granted == true) }
  }
}
