
#include <winsock2.h>
#include <windows.h>
#include <fwpmu.h>
#include <iostream>
#include <string>

#pragma comment(lib, "fwpuclnt.lib")
#pragma comment(lib, "ws2_32.lib")

static const GUID TEST_FILTER_KEY = {
    0x7c3a2b91, 0x4d52, 0x4a11,
    { 0x9a, 0x21, 0x65, 0x82, 0x31, 0x44, 0x90, 0x17 }
};

const char* TARGET_IP = "192.168.137.174";
const UINT32 HOTSPOT_INTERFACE = 3;

bool addBlockFilter(HANDLE engineHandle) {
    UINT32 targetIP = ntohl(inet_addr(TARGET_IP));

    FWPM_FILTER_CONDITION0 conditions[2] = {};

    conditions[0].fieldKey = FWPM_CONDITION_IP_REMOTE_ADDRESS;
    conditions[0].matchType = FWP_MATCH_EQUAL;
    conditions[0].conditionValue.type = FWP_UINT32;
    conditions[0].conditionValue.uint32 = targetIP;

    conditions[1].fieldKey = FWPM_CONDITION_INTERFACE_INDEX;
    conditions[1].matchType = FWP_MATCH_EQUAL;
    conditions[1].conditionValue.type = FWP_UINT32;
    conditions[1].conditionValue.uint32 = HOTSPOT_INTERFACE;

    FWPM_FILTER0 filter = {};
    filter.filterKey = TEST_FILTER_KEY;
    filter.displayData.name =
        const_cast<wchar_t*>(L"Public Wi-Fi Inbound Test Block");
    filter.layerKey = FWPM_LAYER_INBOUND_IPPACKET_V4;
    filter.subLayerKey = FWPM_SUBLAYER_UNIVERSAL;
    filter.action.type = FWP_ACTION_BLOCK;
    filter.weight.type = FWP_EMPTY;
    filter.numFilterConditions = 2;
    filter.filterCondition = conditions;

    DWORD result = FwpmFilterAdd0(
        engineHandle, &filter, nullptr, nullptr
    );

    if (result != ERROR_SUCCESS) {
        std::cout << "Failed to add filter. Error: 0x"
                  << std::hex << result << std::dec << "\n";
        return false;
    }

    std::cout << "Filter added. Traffic blocking is NOT yet confirmed.\n";
    return true;
}

bool removeBlockFilter(HANDLE engineHandle) {
    DWORD result = FwpmFilterDeleteByKey0(
        engineHandle, &TEST_FILTER_KEY
    );

    if (result != ERROR_SUCCESS) {
        std::cout << "Failed to remove filter. Error: 0x"
                  << std::hex << result << std::dec << "\n";
        return false;
    }

    std::cout << "Filter removed successfully.\n";
    return true;
}

int main() {
    FWPM_SESSION0 session = {};
    session.flags = FWPM_SESSION_FLAG_DYNAMIC;

    HANDLE engineHandle = nullptr;

    DWORD result = FwpmEngineOpen0(
        nullptr, RPC_C_AUTHN_WINNT, nullptr,
        &session, &engineHandle
    );

    if (result != ERROR_SUCCESS) {
        std::cout << "WFP connection failed. Error: 0x"
                  << std::hex << result << std::dec << "\n";
        return 1;
    }

    std::cout << "WFP connection successful!\n";
    std::cout << "Target device: " << TARGET_IP << "\n";
    std::cout << "Hotspot interface: " << HOTSPOT_INTERFACE << "\n";

    bool filterAdded = false;
    std::string command;

    while (true) {
        std::cout << "\nCommands: add | remove | status | exit\n> ";

        if (!std::getline(std::cin, command)) break;

        if (command == "add") {
            if (filterAdded) {
                std::cout << "Filter already added.\n";
            } else {
                filterAdded = addBlockFilter(engineHandle);
            }
        }
        else if (command == "remove") {
            if (filterAdded && removeBlockFilter(engineHandle)) {
                filterAdded = false;
            } else if (!filterAdded) {
                std::cout << "No filter added by this helper.\n";
            }
        }
        else if (command == "status") {
            std::cout << "Filter insertion status: "
                      << (filterAdded ? "ADDED" : "NOT ADDED")
                      << "\n";
        }
        else if (command == "exit") {
            break;
        }
        else {
            std::cout << "Unknown command.\n";
        }
    }

    if (filterAdded) {
        removeBlockFilter(engineHandle);
    }

    FwpmEngineClose0(engineHandle);
    std::cout << "WFP Helper closed.\n";

    return 0;
}
