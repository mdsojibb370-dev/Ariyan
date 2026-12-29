package com.nura.ai

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

class NuraNativeBridge(
    private val context: Context,
    private val webView: WebView
) {
    @JavascriptInterface
    fun isNativeApp(): Boolean = true

    @JavascriptInterface
    fun getDeviceInfo(): String {
        return JSONObject().apply {
            put("platform", "android")
            put("version", Build.VERSION.RELEASE ?: "")
            put("sdk", Build.VERSION.SDK_INT)
            put("model", Build.MODEL ?: "")
            put("notificationAccess", isNotificationAccessEnabled())
        }.toString()
    }

    @JavascriptInterface
    fun triggerHaptic() {
        webView.post {
            webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        }
    }

    @JavascriptInterface
    fun shareText(title: String, text: String) {
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, text)
        }
        val chooser = Intent.createChooser(shareIntent, title).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }

    @JavascriptInterface
    fun scheduleReminder(title: String, body: String, triggerAtMillis: Long): Boolean {
        return try {
            ReminderReceiver.ensureChannel(context)
            val id = ((triggerAtMillis / 1000L) and 0x7fffffffL).toInt()
            val intent = Intent(context, ReminderReceiver::class.java).apply {
                putExtra(ReminderReceiver.EXTRA_TITLE, title.take(120))
                putExtra(ReminderReceiver.EXTRA_BODY, body.take(400))
                putExtra(ReminderReceiver.EXTRA_ID, id)
            }
            val pending = PendingIntent.getBroadcast(
                context,
                id,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val safeTime = maxOf(triggerAtMillis, System.currentTimeMillis() + 5_000L)
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, safeTime, pending)
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun isNotificationAccessEnabled(): Boolean {
        return NotificationManagerCompat.getEnabledListenerPackages(context)
            .contains(context.packageName)
    }

    @JavascriptInterface
    fun openNotificationAccessSettings() {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    @JavascriptInterface
    fun openAppSettings() {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    @JavascriptInterface
    fun getRecentNotificationsJson(): String {
        if (!isNotificationAccessEnabled()) return "[]"
        return NuraNotificationService.getRecentAsJson()
    }

    @JavascriptInterface
    fun sendConfirmedNotificationReply(key: String, replyText: String): Boolean {
        if (!isNotificationAccessEnabled()) return false
        return NuraNotificationService.sendConfirmedReply(context, key, replyText)
    }

    @JavascriptInterface
    fun launchInstalledApp(packageName: String): Boolean {
        return try {
            val launch = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(launch)
            true
        } catch (_: Exception) {
            false
        }
    }
}
