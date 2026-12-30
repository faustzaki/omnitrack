package expo.modules.omninative

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/**
 * Memberi tahu pengguna begitu ada transaksi bank, walaupun OmniTrack sedang tertutup.
 * Aturannya dikirim dari src/lib/bankNotif.ts supaya sumbernya satu.
 */
internal object Notifier {
  private const val CHANNEL = "omnitrack-capture"

  private fun patterns(list: JSONArray) = (0 until list.length()).map { Regex(list.getString(it)) }

  fun post(context: Context, pkg: String, title: String, text: String) {
    try {
      val rules = JSONObject(Store.rules(context) ?: return)
      val name = rules.getJSONObject("apps").optString(pkg).ifEmpty { return }
      val all = "$title\n$text".lowercase()
      if (patterns(rules.getJSONArray("never")).any { it.containsMatchIn(all) }) return
      val done = Regex(rules.getString("done")).containsMatchIn(all)
      if (!done && patterns(rules.getJSONArray("promo")).any { it.containsMatchIn(all) }) return
      if (patterns(rules.getJSONArray("moves")).none { it.containsMatchIn(all) }) return
      val before = Regex(rules.getString("notAmount"))
      val moved = Regex(rules.getString("movedBalance"))
      val amount = Regex(rules.getString("amount")).findAll(all)
        .firstOrNull { !before.containsMatchIn(moved.replace(all.substring(0, it.range.first), "")) }
        ?.groupValues?.get(1)?.trimEnd('.', ',') ?: return
      show(context, rules, name, amount)
    } catch (_: Exception) {
      // Pemberitahuan hanya tambahan; transaksinya tetap tersimpan untuk dibaca aplikasi.
    }
  }

  private fun show(context: Context, rules: JSONObject, app: String, amount: String) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, rules.getString("channel"), NotificationManager.IMPORTANCE_DEFAULT))
      Notification.Builder(context, CHANNEL)
    } else {
      @Suppress("DEPRECATION") Notification.Builder(context)
    }
    val body = rules.getString("body").replace("{app}", app).replace("{amount}", amount)
    val notification = builder
      .setSmallIcon(R.drawable.omni_ic_stat)
      .setContentTitle(rules.getString("title").replace("{app}", app).replace("{amount}", amount))
      .setContentText(body)
      .setStyle(Notification.BigTextStyle().bigText(body))
      .setContentIntent(tap)
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      // Isinya nominal uang, jadi disembunyikan di layar terkunci.
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .build()
    // Nominal yang sama dari dua aplikasi (Gojek dan GoPay) cukup satu pemberitahuan.
    manager.notify(CHANNEL, amount.hashCode(), notification)
  }
}
