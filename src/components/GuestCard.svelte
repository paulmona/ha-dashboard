<script lang="ts">
  let { title, ssid, qrImage }: { title: string; ssid: string; qrImage: string } = $props();
</script>

<div class="guest glass">
  <img src={qrImage} alt={`QR code to join ${ssid}`} />
  <div class="text">
    <span class="title">{title}</span>
    <span class="sub">Scan to join the guest Wi-Fi</span>
    <span class="ssid">{ssid}</span>
  </div>
</div>

<style>
  .guest { margin-top: 14px; width: 520px; height: 136px; display: flex; align-items: center; gap: 20px; padding: 12px; border-radius: 22px; text-shadow: none; }
  img { width: 112px; height: 112px; border-radius: 14px; background: #fff; padding: 6px; object-fit: contain; }
  .text { display: flex; flex-direction: column; gap: 4px; }
  .title { font-size: 26px; font-weight: 700; }
  .sub { font-size: 20px; font-weight: 500; opacity: 0.9; }
  .ssid { font-size: 18px; font-weight: 600; opacity: 0.8; }
</style>
