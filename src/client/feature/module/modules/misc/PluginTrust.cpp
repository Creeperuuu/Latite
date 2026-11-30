#include "pch.h"
#include "PluginTrust.h"
#include <algorithm>
#include <cwctype>

PluginTrust::PluginTrust()
    : Module("PluginTrust", L"Plugin Trust",
             L"Mark your own plugins as trusted. Trusted plugins can send chat and skip the untrusted-plugin "
             L"restrictions. Only add plugins you wrote or fully trust.",
             GAME) {
    addSetting("trustedPlugins", L"Trusted plugins",
               L"Plugin folder names separated by commas, e.g. MyPlugin, OtherPlugin", this->trustedPlugins);
    instance = this;
}

PluginTrust::~PluginTrust() {
    if (instance == this) instance = nullptr;
}

bool PluginTrust::isFolderTrusted(std::wstring const& folderName) {
    if (!instance) return false;

    auto lower = [](std::wstring s) {
        std::transform(s.begin(), s.end(), s.begin(), [](wchar_t c) { return static_cast<wchar_t>(std::towlower(c)); });
        return s;
    };

    const std::wstring list = std::get<TextValue>(instance->trustedPlugins).str;
    const std::wstring target = lower(folderName);

    size_t start = 0;
    while (start <= list.size()) {
        size_t end = list.find_first_of(L",;\n", start);
        if (end == std::wstring::npos) end = list.size();

        std::wstring entry = list.substr(start, end - start);
        auto first = entry.find_first_not_of(L" \t\r");
        if (first != std::wstring::npos) {
            auto last = entry.find_last_not_of(L" \t\r");
            if (lower(entry.substr(first, last - first + 1)) == target) return true;
        }
        start = end + 1;
    }
    return false;
}
