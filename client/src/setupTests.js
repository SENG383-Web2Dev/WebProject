import '@testing-library/jest-dom/vitest'

// jsdom lacks the native dialog methods. Playwright exercises the modal in Chromium.
HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
HTMLDialogElement.prototype.close ??= function () { this.open = false }
