package com.nura.ai

import android.app.Notification
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArrayList

data class CapturedMessage(
    val key: String,
    val sourceApp: String,
    val senderName: String,
    val text: String,
    val timestamp: Long,
    val replyAction: Notification.Action?
)

class NuraNotificationService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val pkg = sbn.packageName ?: return
        val sourceApp = when (pkg) {
            "com.whatsapp", "com.whatsapp.w4b" -> "whatsapp"
            "com.facebook.orca" -> "messenger"
            else -> return
        }

        val extras = sbn.notification?.extras ?: return
        val sender = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: return
        val body = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: return
        if (body.isEmpty() || sbn.isOngoing) return

        val replyAction = findReplyAction(sbn.notification)
        val entry = CapturedMessage(
            key = sbn.key,
            sourceApp = sourceApp,
            senderName = sender.take(80),
            text = body.take(1000),
            timestamp = sbn.postTime,
            replyAction = replyAction
        )

        recentMessages.removeAll { it.key == sbn.key }
        recentMessages.add(0, entry)
        while (recentMessages.size > 20) {
            recentMessages.removeAt(recentMessages.lastIndex)
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        recentMessages.removeAll { it.key == sbn.key }
    }

    private fun findReplyAction(notification: Notification): Notification.Action? {
        val actions = notification.actions ?: return null
        return actions.firstOrNull { action ->
            val inputs = action.remoteInputs
            inputs != null && inputs.isNotEmpty()
        }
    }

    companion object {
        private val recentMessages = CopyOnWriteArrayList<CapturedMessage>()

        fun getRecentAsJson(): String {
            val arr = JSONArray()
            for (m in recentMessages) {
                arr.put(
                    JSONObject().apply {
                        put("key", m.key)
                        put("sourceApp", m.sourceApp)
                        put("senderName", m.senderName)
                        put("text", m.text)
                        put("timestamp", m.timestamp)
                        put("canReply", m.replyAction != null)
                    }
                )
            }
            return arr.toString()
        }

        fun sendConfirmedReply(serviceContext: android.content.Context, key: String, replyText: String): Boolean {
            val msg = recentMessages.firstOrNull { it.key == key } ?: return false
            val action = msg.replyAction ?: return false
            val remoteInputs = action.remoteInputs ?: return false
            if (remoteInputs.isEmpty() || replyText.isBlank()) return false

            return try {
                val intent = Intent()
                val bundle = Bundle()
                for (ri in remoteInputs) {
                    bundle.putCharSequence(ri.resultKey, replyText)
                }
                RemoteInput.addResultsToIntent(remoteInputs, intent, bundle)
                action.actionIntent.send(serviceContext, 0, intent)
                true
            } catch (_: Exception) {
                false
            }
        }
    }
}
