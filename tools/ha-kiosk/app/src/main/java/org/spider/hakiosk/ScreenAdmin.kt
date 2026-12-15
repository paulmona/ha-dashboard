package org.spider.hakiosk

import android.app.admin.DeviceAdminReceiver

/** Device admin with the single "lock the screen" policy: the only way an app can turn the screen off on demand. */
class ScreenAdmin : DeviceAdminReceiver()
