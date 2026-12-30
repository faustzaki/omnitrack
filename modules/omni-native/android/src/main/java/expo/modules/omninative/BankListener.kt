package expo.modules.omninative

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Menyimpan notifikasi dari aplikasi bank yang dipilih saja; aplikasi lain tidak dibaca isinya.
 * Tidak ada yang dikirim ke internet; teksnya diolah di HP ini.
 */
class BankListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null || sbn.packageName !in Store.watchedApps(this)) return
    if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = sbn.notification.extras ?: return
    // Spasi khusus di "Rp 25.000" tidak dikenali \s milik Java, jadi diseragamkan dulu.
    fun read(value: CharSequence?) = value?.toString().orEmpty().replace('\u00A0', ' ').replace('\u202F', ' ')
    val title = read(extras.getCharSequence(Notification.EXTRA_TITLE)).take(200)
    val text = read(
      extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
        ?: extras.getCharSequence(Notification.EXTRA_TEXT)
        ?: extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.joinToString("\n")
    ).take(1000)
    val all = "$title $text"
    if (all.isBlank() || SECRET.containsMatchIn(all)) return
    Store.seen(applicationContext, sbn.packageName, title, text, sbn.postTime)
    if (!MONEY.containsMatchIn(all)) return
    if (Store.capture(applicationContext, sbn.packageName, title, text, sbn.postTime)) {
      Notifier.post(applicationContext, sbn.packageName, title, text)
    }
  }

  private companion object {
    val MONEY = Regex("(?i)\\b(rp|idr)\\.?\\s*\\d")
    val SECRET = Regex("(?i)\\b(otp|kode verifikasi|verification code)\\b")
  }
}
