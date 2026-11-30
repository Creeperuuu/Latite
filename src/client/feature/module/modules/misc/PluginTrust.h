#pragma once
#include "../../Module.h"

// Lets the user mark their own plugins as trusted from the ClickGUI, without a rebuild
// and without needing the plugin's hash to be on the official trusted list.
class PluginTrust : public Module {
public:
    PluginTrust();
    virtual ~PluginTrust();

    // folderName is the plugin's folder name inside the plugins directory (case-insensitive).
    static bool isFolderTrusted(std::wstring const& folderName);

private:
    ValueType trustedPlugins = TextValue(L"");
    inline static PluginTrust* instance = nullptr;
};
