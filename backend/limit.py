import sys
import time
import pydivert

ip = sys.argv[1]
mbps = float(sys.argv[2])

if not ip.startswith("192.168.137.") or mbps <= 0:
    sys.exit("Contoh: python limit.py 192.168.137.195 1")

rate = mbps * 125000           # byte per detik
burst = max(rate / 4, 65535)   # kapasitas ember
tokens = burst
last = time.monotonic()

aturan = f"ip.SrcAddr == {ip} or ip.DstAddr == {ip}"
with pydivert.WinDivert(aturan, layer=pydivert.Layer.NETWORK_FORWARD) as w:
    print(f"{ip} dibatasi {mbps} Mbps. Ctrl+C untuk berhenti.")
    for packet in w:
        now = time.monotonic()
        tokens = min(burst, tokens + (now - last) * rate)  # isi ulang
        last = now
        size = len(packet.raw)
        if tokens >= size:     # jatah cukup: loloskan
            tokens -= size
            w.send(packet)
        # kalau tidak cukup: paket dibuang