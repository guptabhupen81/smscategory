package expo.modules.calllog

import android.Manifest
import android.content.ContentResolver
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.provider.CallLog
import android.util.Log
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.Promise

class ExpoCallLogModule : Module() {
  companion object {
    private const val TAG = "ExpoCallLog"
  }

  override fun definition() = ModuleDefinition {
    Name("ExpoCallLog")

    AsyncFunction("hasPermission") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val permission = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.READ_CALL_LOG
      )
      Log.d(TAG, "hasPermission: ${permission == PackageManager.PERMISSION_GRANTED}")
      permission == PackageManager.PERMISSION_GRANTED
    }

    AsyncFunction("getCallLogs") { limit: Int ->
      val context = appContext.reactContext
      if (context == null) {
        Log.e(TAG, "Context is null")
        return@AsyncFunction emptyList<Map<String, Any?>>()
      }

      val permission = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.READ_CALL_LOG
      )

      if (permission != PackageManager.PERMISSION_GRANTED) {
        Log.e(TAG, "Permission not granted")
        return@AsyncFunction emptyList<Map<String, Any?>>()
      }

      val callLogs = mutableListOf<Map<String, Any?>>()
      val resolver: ContentResolver = context.contentResolver
      val uri: Uri = CallLog.Calls.CONTENT_URI

      val projection = arrayOf(
        CallLog.Calls._ID,
        CallLog.Calls.NUMBER,
        CallLog.Calls.CACHED_NAME,
        CallLog.Calls.TYPE,
        CallLog.Calls.DATE,
        CallLog.Calls.DURATION
      )

      val sortOrder = "${CallLog.Calls.DATE} DESC"
      val limitClause = if (limit > 0) " LIMIT $limit" else ""

      try {
        val cursor: Cursor? = resolver.query(
          uri,
          projection,
          null,
          null,
          sortOrder + limitClause
        )

        cursor?.use {
          val idIndex = it.getColumnIndex(CallLog.Calls._ID)
          val numberIndex = it.getColumnIndex(CallLog.Calls.NUMBER)
          val nameIndex = it.getColumnIndex(CallLog.Calls.CACHED_NAME)
          val typeIndex = it.getColumnIndex(CallLog.Calls.TYPE)
          val dateIndex = it.getColumnIndex(CallLog.Calls.DATE)
          val durationIndex = it.getColumnIndex(CallLog.Calls.DURATION)

          Log.d(TAG, "Found ${it.count} call log entries")

          while (it.moveToNext()) {
            val entry = mapOf(
              "id" to (if (idIndex >= 0) it.getString(idIndex) else ""),
              "number" to (if (numberIndex >= 0) it.getString(numberIndex) else ""),
              "name" to (if (nameIndex >= 0) it.getString(nameIndex) else null),
              "type" to (if (typeIndex >= 0) it.getInt(typeIndex) else 0),
              "date" to (if (dateIndex >= 0) it.getLong(dateIndex) else 0L),
              "duration" to (if (durationIndex >= 0) it.getInt(durationIndex) else 0)
            )
            callLogs.add(entry)
          }
        }

        Log.d(TAG, "Returning ${callLogs.size} call logs")
      } catch (e: Exception) {
        Log.e(TAG, "Error querying call logs: ${e.message}", e)
      }

      callLogs
    }
  }
}
