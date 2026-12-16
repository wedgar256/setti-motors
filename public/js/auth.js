/* Ssetti Motors — sign in / create account dialog */

import { api } from './api.js';
import { closeModal, mountModal } from './utils.js';

export function openAuthModal(state, ctx, { mode = 'login', message = '', pendingAction = null } = {}) {
  let currentMode = mode === 'register' ? 'register' : 'login';

  const modal = mountModal(
    `
    <h3 id="authTitle">Welcome back</h3>
    <p id="authIntro"></p>
    <div class="auth-tabs" role="tablist" aria-label="Account options">
      <button type="button" role="tab" data-auth-tab="login">Sign in</button>
      <button type="button" role="tab" data-auth-tab="register">Create account</button>
    </div>
    <form class="auth-form" id="authForm" novalidate>
      <div class="form-error" id="authError" role="alert" hidden></div>
      <div id="authFields"></div>
      <button class="btn btn-gold btn-block" type="submit" id="authSubmit">Sign in</button>
    </form>
    <p class="auth-note" id="authNote"></p>
    <p class="auth-note" style="margin-top:.5rem">By continuing you agree to be contacted about your Ssetti Motors account, saved cars and requests.</p>
    `,
    { size: 'modal-sm' },
  );

  const titleEl = modal.root.querySelector('#authTitle');
  const introEl = modal.root.querySelector('#authIntro');
  const fieldsEl = modal.root.querySelector('#authFields');
  const form = modal.root.querySelector('#authForm');
  const errorEl = modal.root.querySelector('#authError');
  const submitBtn = modal.root.querySelector('#authSubmit');
  const noteEl = modal.root.querySelector('#authNote');
  const tabs = [...modal.root.querySelectorAll('[data-auth-tab]')];

  function paint() {
    const isRegister = currentMode === 'register';
    titleEl.textContent = isRegister ? 'Create your account' : 'Welcome back';
    introEl.textContent = message || (isRegister
      ? 'Save your favourite cars, keep a cart and track your requests from any visit.'
      : 'Sign in to view your saved cars, cart and requests.');
    tabs.forEach((tab) => {
      const active = tab.dataset.authTab === currentMode;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    submitBtn.textContent = isRegister ? 'Create account' : 'Sign in';
    if (isRegister) {
      fieldsEl.innerHTML = `
        <label>Full name
          <input type="text" name="name" id="authName" autocomplete="name" placeholder="e.g. Namono Grace" required>
        </label>
        <label>Email address
          <input type="email" name="email" id="authEmail" autocomplete="email" placeholder="you@example.com" required>
        </label>
        <label>Phone / WhatsApp <span class="muted">(optional)</span>
          <input type="tel" name="phone" id="authPhone" autocomplete="tel" placeholder="0700 000 000">
        </label>
        <div class="form-grid">
          <label>Password
            <input type="password" name="password" id="authPassword" autocomplete="new-password" placeholder="At least 8 characters" minlength="8" required>
          </label>
          <label>Confirm password
            <input type="password" name="confirmPassword" id="authConfirm" autocomplete="new-password" placeholder="Repeat password" minlength="8" required>
          </label>
        </div>`;
      noteEl.innerHTML = 'Already have an account? <button type="button" data-auth-tab="login">Sign in instead</button>';
    } else {
      fieldsEl.innerHTML = `
        <label>Email address
          <input type="email" name="email" id="authEmail" autocomplete="email" placeholder="you@example.com" required>
        </label>
        <label>Password
          <input type="password" name="password" id="authPassword" autocomplete="current-password" placeholder="Your password" required>
        </label>`;
      noteEl.innerHTML = 'New to Ssetti Motors? <button type="button" data-auth-tab="register">Create a free account</button>';
    }
    errorEl.hidden = true;
    errorEl.textContent = '';
    const firstInput = fieldsEl.querySelector('input');
    if (firstInput) setTimeout(() => firstInput.focus(), 30);
  }

  function showError(text) {
    errorEl.textContent = text;
    errorEl.hidden = false;
  }

  modal.root.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-auth-tab]');
    if (!tab) return;
    currentMode = tab.dataset.authTab === 'register' ? 'register' : 'login';
    paint();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    const payload = {
      email: String(fd.get('email') || '').trim(),
      password: String(fd.get('password') || ''),
    };
    if (!payload.email || !payload.password) {
      showError('Please enter your email and password.');
      return;
    }
    if (currentMode === 'register') {
      payload.name = String(fd.get('name') || '').trim();
      payload.phone = String(fd.get('phone') || '').trim();
      const confirm = String(fd.get('confirmPassword') || '');
      if (payload.name.length < 2) {
        showError('Please enter your full name.');
        return;
      }
      if (payload.password.length < 8) {
        showError('Password must be at least 8 characters long.');
        return;
      }
      if (payload.password !== confirm) {
        showError('Passwords do not match. Please re-type them.');
        return;
      }
    }
    submitBtn.disabled = true;
    const originalLabel = submitBtn.textContent;
    submitBtn.textContent = currentMode === 'register' ? 'Creating account…' : 'Signing in…';
    try {
      const data = await api.post(`/api/auth/${currentMode}`, payload);
      state.user = data.user;
      try {
        await ctx.syncSession();
      } catch {
        /* the sign-in itself succeeded; bootstrap can retry on the next refresh */
      }
      closeModal();
      ctx.onAuthComplete(data.user, pendingAction, currentMode);
    } catch (err) {
      showError(err.message || 'Could not sign in. Please try again.');
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });

  paint();
  return modal;
}
