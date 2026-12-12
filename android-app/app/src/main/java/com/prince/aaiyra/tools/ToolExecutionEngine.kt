package com.prince.aaiyra.tools

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.provider.MediaStore
import com.prince.aaiyra.domain.models.PendingConfirmation
import com.prince.aaiyra.domain.models.ToolExecutionResult
import com.prince.aaiyra.permissions.PermissionManager
import org.json.JSONObject
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

class ToolExecutionEngine(
    private val context: Context,
    private val permissionManager: PermissionManager,
    private val appLauncher: AppLauncher,
    private val contactManager: ContactManager,
    private val callingManager: CallingManager
) {
    fun execute(
        callId: String,
        toolName: String,
        args: JSONObject,
        onRequireConfirmation: (PendingConfirmation) -> Unit,
        onResultReady: (JSONObject) -> Unit
    ) {
        when (toolName) {
            "openApp", "open_windows_app" -> {
                val pkg = args.optString("packageName", args.optString("app_name", ""))
                val res = appLauncher.openApp(pkg)
                onResultReady(res.toJson())
            }
            "searchContact" -> {
                val name = args.optString("contactName", "")
                val res = contactManager.searchContact(name)
                res.onSuccess { list ->
                    val summary = if (list.isEmpty()) "No matching contacts found." else
                        list.joinToString("; ") { "${it.name}: ${it.phoneNumber}" }
                    onResultReady(ToolExecutionResult("searchContact", true, summary).toJson())
                }.onFailure { err ->
                    onResultReady(ToolExecutionResult("searchContact", false, err.message ?: "Permission denied").toJson())
                }
            }
            "requestCall", "call_contact" -> {
                val query = args.optString("contactName", args.optString("contact_name", ""))
                val contactResult = contactManager.searchContact(query)
                contactResult.onSuccess { matches ->
                    val first = matches.firstOrNull()
                    if (first == null) {
                        onResultReady(ToolExecutionResult("requestCall", false, "Contact '$query' not found.").toJson())
                    } else {
                        onRequireConfirmation(
                            PendingConfirmation(
                                callId = callId,
                                toolName = toolName,
                                title = "Confirm Call",
                                detail = "Call ${first.name} (${first.phoneNumber})?",
                                onApprove = {
                                    onResultReady(callingManager.openDialer(first.phoneNumber, first.name).toJson())
                                },
                                onDeny = {
                                    onResultReady(ToolExecutionResult("requestCall", false, "Call cancelled by Prince.").toJson())
                                }
                            )
                        )
                    }
                }.onFailure { err ->
                    onResultReady(ToolExecutionResult("requestCall", false, err.message ?: "READ_CONTACTS required").toJson())
                }
            }
            "prepareWhatsAppMessage", "send_message" -> {
                val contact = args.optString("contactName", args.optString("contact_name", ""))
                val msg = args.optString("message", "")
                val contactResult = contactManager.searchContact(contact)
                contactResult.onSuccess { matches ->
                    val first = matches.firstOrNull()
                    if (first == null) {
                        onResultReady(ToolExecutionResult("prepareWhatsAppMessage", false, "Contact '$contact' not found.").toJson())
                    } else {
                        onRequireConfirmation(
                            PendingConfirmation(
                                callId = callId,
                                toolName = toolName,
                                title = "Review WhatsApp Message",
                                detail = "To ${first.name}: \"$msg\"",
                                onApprove = {
                                    onResultReady(callingManager.prepareWhatsAppMessage(first.phoneNumber, msg).toJson())
                                },
                                onDeny = {
                                    onResultReady(ToolExecutionResult("prepareWhatsAppMessage", false, "Message cancelled by Prince.").toJson())
                                }
                            )
                        )
                    }
                }.onFailure { err ->
                    onResultReady(ToolExecutionResult("prepareWhatsAppMessage", false, err.message ?: "READ_CONTACTS required").toJson())
                }
            }
            "prepareGmail", "prepare_gmail" -> {
                val email = args.optString("recipientEmail", args.optString("recipient_email", ""))
                val subject = args.optString("subject", "")
                val body = args.optString("body", "")
                onRequireConfirmation(
                    PendingConfirmation(
                        callId = callId,
                        toolName = toolName,
                        title = "Review Email Draft",
                        detail = "To: $email\nSubject: $subject",
                        onApprove = { onResultReady(callingManager.prepareGmail(email, subject, body).toJson()) },
                        onDeny = { onResultReady(ToolExecutionResult("prepareGmail", false, "Email cancelled.").toJson()) }
                    )
                )
            }
            "getDeviceStatus", "get_battery_status", "get_system_information" -> {
                val battStatus = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                val level = battStatus?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
                val scale = battStatus?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
                val pct = if (level >= 0) (level * 100) / scale else -1
                val cm = context.getSystemService(ConnectivityManager::class.java)
                val net = cm.getNetworkCapabilities(cm.activeNetwork)
                val connType = when {
                    net?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true -> "Wi-Fi"
                    net?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true -> "Cellular"
                    else -> "Offline"
                }
                onResultReady(ToolExecutionResult("getDeviceStatus", true, "Battery: $pct%, Network: $connType").toJson())
            }
            "getLocalTime", "get_local_time" -> {
                val now = ZonedDateTime.now().format(DateTimeFormatter.RFC_1123_DATE_TIME)
                onResultReady(ToolExecutionResult("getLocalTime", true, now).toJson())
            }
            "requestCamera", "activate_camera" -> {
                if (!permissionManager.isGranted(android.Manifest.permission.CAMERA)) {
                    onResultReady(ToolExecutionResult("requestCamera", false, "CAMERA permission required.").toJson())
                } else {
                    val camIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(camIntent)
                    onResultReady(ToolExecutionResult("requestCamera", true, "Opened camera workflow.").toJson())
                }
            }
            else -> onResultReady(ToolExecutionResult(toolName, false, "Unsupported native tool '$toolName'.").toJson())
        }
    }

    private fun ToolExecutionResult.toJson(): JSONObject = JSONObject().apply {
        put("toolName", toolName)
        put("success", success)
        put("message", message)
    }
}
