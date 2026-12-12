package com.prince.aaiyra.tools

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.prince.aaiyra.domain.models.ToolExecutionResult
import java.net.URLEncoder

class CallingManager(private val context: Context) {
    /**
     * Opens the system dialer pre-filled with the confirmed number so the user remains in full control.
     */
    fun openDialer(phoneNumber: String, displayName: String): ToolExecutionResult {
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${Uri.encode(phoneNumber)}")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return ToolExecutionResult("requestCall", true, "Opened dialer for $displayName ($phoneNumber).")
    }

    fun prepareWhatsAppMessage(phoneNumber: String, message: String): ToolExecutionResult {
        val cleanPhone = phoneNumber.replace(Regex("[^0-9+]"), "")
        val encoded = URLEncoder.encode(message, "UTF-8")
        val uri = Uri.parse("https://wa.me/$cleanPhone?text=$encoded")
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            ToolExecutionResult("prepareWhatsAppMessage", true, "Opened WhatsApp draft for review.")
        } catch (e: Exception) {
            ToolExecutionResult("prepareWhatsAppMessage", false, "WhatsApp is not available: ${e.message}")
        }
    }

    fun prepareGmail(recipientEmail: String, subject: String, body: String): ToolExecutionResult {
        val intent = Intent(Intent.ACTION_SENDTO).apply {
            data = Uri.parse("mailto:")
            putExtra(Intent.EXTRA_EMAIL, arrayOf(recipientEmail))
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, body)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            ToolExecutionResult("prepareGmail", true, "Opened email composer for $recipientEmail.")
        } catch (e: Exception) {
            ToolExecutionResult("prepareGmail", false, "No email app available: ${e.message}")
        }
    }
}
