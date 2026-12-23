package expo.modules.omninative

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Menyimpan notifikasi bernominal dari aplikasi bank yang dipilih saja. Selain itu tidak
 * dibaca isinya. Tidak ada yang dikirim ke internet; teksnya diolah saat aplikasi dibuka.
 */
class BankListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null || sbn.packageName !in Store.watchedApps(this)) return
    if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = sbn.notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().take(200)
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty().take(1000)
    val all = "$title $text"
    if (!MONEY.containsMatchIn(all) || SECRET.containsMatchIn(all)) return
    Store.capture(applicationContext, sbn.packageName, title, text, sbn.postTime)
  }

  private companion object {
    val MONEY = Regex("(?i)\\b(rp|idr)\\.?\\s*\\d")
    val SECRET = Regex("(?i)\\b(otp|kode verifikasi|verification code)\\b")
  }
}
