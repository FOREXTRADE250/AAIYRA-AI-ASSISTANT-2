package com.prince.aaiyra.tools

import android.Manifest
import android.content.Context
import android.provider.ContactsContract
import com.prince.aaiyra.permissions.PermissionManager

data class ContactMatch(val name: String, val phoneNumber: String)

class ContactManager(
    private val context: Context,
    private val permissionManager: PermissionManager
) {
    fun searchContact(query: String): Result<List<ContactMatch>> {
        if (!permissionManager.isGranted(Manifest.permission.READ_CONTACTS)) {
            return Result.failure(SecurityException("READ_CONTACTS permission has not been granted."))
        }
        val results = mutableListOf<ContactMatch>()
        val cursor = context.contentResolver.query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            ),
            "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} LIKE ?",
            arrayOf("%$query%"),
            "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC"
        )
        cursor?.use {
            val nameIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
            val numIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
            while (it.moveToNext() && results.size < 5) {
                val name = if (nameIdx >= 0) it.getString(nameIdx) else ""
                val num = if (numIdx >= 0) it.getString(numIdx) else ""
                if (name.isNotBlank() && num.isNotBlank()) {
                    results.add(ContactMatch(name, num))
                }
            }
        }
        return Result.success(results)
    }
}
