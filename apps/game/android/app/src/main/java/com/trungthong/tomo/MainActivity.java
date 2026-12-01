package com.trungthong.tomo;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Vẽ tràn dưới thanh trạng thái / điều hướng (bắt buộc khi nhắm Android 15+); vùng an toàn do plugin SystemBars
        // (insetsHandling: 'css') báo cho CSS qua --safe-area-inset-*.
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
    }
}
