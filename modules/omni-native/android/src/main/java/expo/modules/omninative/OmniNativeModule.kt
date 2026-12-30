package expo.modules.omninative

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.speech.RecognizerIntent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val LISTEN = 7301

class OmniNativeModule : Module() {
  private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private var listening: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("OmniNative")

    Function("hasNotificationAccess") {
      Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty()
        .split(":").any { ComponentName.unflattenFromString(it)?.packageName == context.packageName }
    }

    Function("openNotificationAccess") {
      val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) throw ActivityNotFoundException()
        val component = ComponentName(context, BankListener::class.java).flattenToString()
        context.startActivity(
          Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
            .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, component)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      } catch (_: ActivityNotFoundException) {
        context.startActivity(list)
      }
    }

    // Hanya bisa melihat aplikasi yang didaftarkan di <queries> pada AndroidManifest.
    Function("installedApps") { apps: List<String> ->
      apps.filter { app ->
        try { context.packageManager.getPackageInfo(app, 0); true } catch (_: PackageManager.NameNotFoundException) { false }
      }
    }

    Function("setWatchedApps") { apps: List<String> -> Store.setWatchedApps(context, apps) }

    // Sebagian HP mematikan pembaca notifikasi di latar belakang; ini menyambungkannya lagi.
    Function("reconnectListener") {
      NotificationListenerService.requestRebind(ComponentName(context, BankListener::class.java))
    }

    Function("setNotifyRules") { json: String -> Store.setRules(context, json) }

    Function("readRecent") { Store.recent(context).toString() }

    Function("readCaptured") { Store.captured(context).toString() }

    Function("removeCaptured") { ids: List<String> -> Store.remove(context, ids.toSet()) }

    Function("setWidget") { json: String ->
      Store.setWidget(context, json)
      TodayWidget.refresh(context)
    }

    // Memakai layar suara bawaan HP, jadi aplikasi tidak perlu izin mikrofon. Null: dibatalkan.
    AsyncFunction("listen") { language: String, prompt: String, promise: Promise ->
      listening?.resolve(null)
      listening = null
      val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
        .putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
      try {
        appContext.throwingActivity.startActivityForResult(intent, LISTEN)
        listening = promise
      } catch (e: ActivityNotFoundException) {
        promise.reject("ERR_NO_SPEECH", "No speech recognizer", e)
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, result ->
      if (result.requestCode == LISTEN) {
        val text = if (result.resultCode == Activity.RESULT_OK) result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null
        listening?.resolve(text)
        listening = null
      }
    }
  }
}
