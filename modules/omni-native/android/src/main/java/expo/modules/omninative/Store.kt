package expo.modules.omninative

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Data kecil yang dipakai bersama oleh aplikasi, pembaca notifikasi, dan widget. */
internal object Store {
  private const val MAX = 200

  private fun prefs(context: Context) = context.getSharedPreferences("omni-native", Context.MODE_PRIVATE)

  fun watchedApps(context: Context): Set<String> = prefs(context).getStringSet("apps", emptySet()) ?: emptySet()

  fun setWatchedApps(context: Context, apps: List<String>) {
    prefs(context).edit().putStringSet("apps", apps.toSet()).apply()
  }

  fun captured(context: Context): JSONArray =
    try { JSONArray(prefs(context).getString("captured", "[]")) } catch (_: Exception) { JSONArray() }

  @Synchronized
  fun capture(context: Context, pkg: String, title: String, text: String, time: Long) {
    val list = captured(context)
    for (i in 0 until list.length()) {
      val o = list.getJSONObject(i)
      // Aplikasi sering menerbitkan ulang notifikasi yang sama dalam hitungan detik.
      if (o.getString("pkg") == pkg && o.getString("title") == title && o.getString("text") == text && time - o.getLong("time") < 60_000) return
    }
    list.put(JSONObject().put("id", "$time-${(pkg + title + text).hashCode().toUInt()}").put("pkg", pkg).put("title", title).put("text", text).put("time", time))
    while (list.length() > MAX) list.remove(0)
    prefs(context).edit().putString("captured", list.toString()).apply()
  }

  @Synchronized
  fun remove(context: Context, ids: Set<String>) {
    val list = captured(context)
    val rest = JSONArray()
    for (i in 0 until list.length()) if (list.getJSONObject(i).getString("id") !in ids) rest.put(list.getJSONObject(i))
    prefs(context).edit().putString("captured", rest.toString()).apply()
  }

  fun widget(context: Context): JSONObject? =
    try { prefs(context).getString("widget", null)?.let { JSONObject(it) } } catch (_: Exception) { null }

  fun setWidget(context: Context, json: String) {
    prefs(context).edit().putString("widget", json).apply()
  }
}
