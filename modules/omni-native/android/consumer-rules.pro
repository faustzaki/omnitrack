# expo-notifications menyimpan jadwal pengingat lewat serialisasi Java. Tanpa ini R8 membuang
# writeObject/readObject dan mengganti nama kelas, sehingga pengingat gagal dijadwalkan atau dibaca.
-keep class expo.modules.notifications.** { *; }
-keepclassmembers class * implements java.io.Serializable {
  private void writeObject(java.io.ObjectOutputStream);
  private void readObject(java.io.ObjectInputStream);
  java.lang.Object writeReplace();
  java.lang.Object readResolve();
}
