package expo.modules.omninative

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Sisa uang hari ini, dengan tombol catat dan suara. Angkanya dihitung aplikasi untuk beberapa hari ke depan. */
class TodayWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val data = Store.widget(context)
    val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    val amount = data?.optJSONObject("days")?.optString(today).orEmpty()
    val views = RemoteViews(context.packageName, R.layout.omni_today_widget).apply {
      setTextViewText(R.id.omni_label, data?.optString("label").orEmpty().ifEmpty { "OmniTrack" })
      setTextViewText(R.id.omni_amount, amount.ifEmpty { data?.optString("stale").orEmpty().ifEmpty { context.getString(R.string.omni_open) } })
      setOnClickPendingIntent(R.id.omni_root, open(context, 1, "omnitrack:///"))
      setOnClickPendingIntent(R.id.omni_add, open(context, 2, "omnitrack:///finance/transaction"))
      setOnClickPendingIntent(R.id.omni_voice, open(context, 3, "omnitrack:///finance/transaction?voice=1"))
    }
    ids.forEach { manager.updateAppWidget(it, views) }
  }

  private fun open(context: Context, code: Int, url: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  companion object {
    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, TodayWidget::class.java))
      if (ids.isNotEmpty()) TodayWidget().onUpdate(context, manager, ids)
    }
  }
}
