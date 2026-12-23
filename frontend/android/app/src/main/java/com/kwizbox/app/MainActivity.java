package com.kwizbox.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KwizBoxTransportPlugin.class);
        registerPlugin(KwizBoxExportsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
