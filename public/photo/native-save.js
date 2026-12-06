// FileSaver uses the host's saveAs implementation when present. WebKit has no
// browser download manager, so use the same Save panel as the project toolbar.
if (window.webkit?.messageHandlers?.photo) {
  window.saveAs = async (blob, name) => {
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      await window.webkit.messageHandlers.photo.postMessage({ action: 'save', name, data });
    } catch (error) {
      document.getElementById('photo-status').textContent = error.message || String(error);
    }
  };
}
