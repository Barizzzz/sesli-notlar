package com.seslinotlar.app

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/**
 * Uygulama kapalıyken widget'ı masaüstü merkeziyle eşitleyen sistem işi.
 *
 * MIUI'de alarm yayınıyla süreç başlatma engellenebildiği için bu iş
 * JobScheduler üzerinden çalışır; sistem, işi ekran kapalıyken de çalıştırmaya
 * daha yatkındır.
 */
class WidgetRefreshWorker(
  context: Context,
  params: WorkerParameters,
) : Worker(context, params) {
  override fun doWork(): Result {
    try {
      WidgetSync.refreshBlocking(applicationContext)
      WidgetSync.scheduleNext(applicationContext)
    } catch (_: Exception) {
    }
    return Result.success()
  }
}
