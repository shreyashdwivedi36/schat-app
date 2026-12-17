/**
 * ============================================================================
 * SChat - Real-Time Messaging Platform
 * Copyright (c) 2026 Shreyash Dwivedi (@shreyashdwivedi36). All Rights Reserved.
 *
 * This software and its associated documentation are the exclusive proprietary
 * property of Shreyash Dwivedi. Unauthorized copying, modification, distribution,
 * sublicensing, or commercial use is strictly prohibited.
 * ============================================================================
 */
// SChat Realtime Animated Chat App Core Frontend Logic
import { MotionFX } from './motion-fx.js';


let isRefreshing = false;
navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (!isRefreshing) {
    isRefreshing = true;
    window.location.reload();
  }
});

const startSChat = () => {
  // Dismiss Startup Splash Screen with Smooth Cinematic Dissolve
  const dismissSplashScreen = () => {
    if (window.__splashFailsafe) {
      clearTimeout(window.__splashFailsafe);
      window.__splashFailsafe = null;
    }
    const splash = document.getElementById('appSplashScreen');
    if (!splash) return;
    setTimeout(() => {
      splash.classList.add('fade-out');
      setTimeout(() => {
        if (splash.parentNode) splash.parentNode.removeChild(splash);
      }, 550);
    }, 300);
  };
  window.dismissSplashScreen = dismissSplashScreen;
  // Safety watchdog: dismiss splash screen within 2s even if subtasks stall
  setTimeout(dismissSplashScreen, 2000);

  function escapeHtml(str) {
    if (!str || typeof str !== 'string') return '';
    return str.replace(/[&<>'"]/g, tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag));
  }

  // ==========================================
  // UNIVERSAL FLOATING TOAST ENGINE
  // ==========================================
  function getToastContainer() {
    let container = document.getElementById('globalToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'globalToastContainer';
      document.body.appendChild(container);
    }
    return container;
  }

  function showAppToast(message, type = 'info') {
    if (!message) return;
    const container = getToastContainer();
    const toast = document.createElement('div');
    toast.className = `global-toast toast-${type}`;
    
    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'error') icon = '⚠️';
    
    toast.innerHTML = `<span style="font-size: 1.1rem; line-height: 1;">${icon}</span> <span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast-leaving');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 3200);
  }

  function showAlert(message, type = 'error') {
    showAppToast(message, type);
    if (typeof authAlert !== 'undefined' && authAlert) {
      authAlert.textContent = message;
      authAlert.className = `alert-banner ${type}`;
      authAlert.classList.remove('hidden');
      setTimeout(() => authAlert.classList.add('hidden'), 4000);
    }
  }
  window.showAlert = showAlert;
  window.showAppToast = showAppToast;

  // ==========================================
  // PROTECTED AVATARS & COMPRESSION HELPERS
  // ==========================================
  const isImageAvatar = (avatar) => {
    if (!avatar) return false;
    return typeof avatar === 'string' && (avatar.startsWith('http://') || avatar.startsWith('https://') || avatar.startsWith('data:image/') || avatar.startsWith('/'));
  };

  const renderAvatarHTML = (avatar, username = '', extraClass = '', onClickAttr = '') => {
    const isImg = isImageAvatar(avatar);
    const escapedUser = escapeHtml(username || 'User');
    const clickHandler = onClickAttr ? `onclick="${onClickAttr}"` : '';
    
    if (isImg) {
      const safeUrl = escapeHtml(avatar);
      return `<div class="avatar-shield ${extraClass}" style="background-image: url('${safeUrl}');" aria-label="${escapedUser}'s avatar" ${clickHandler}></div>`;
    } else {
      const char = escapeHtml(avatar || '👤');
      return `<div class="avatar-shield avatar-shield-emoji ${extraClass}" aria-label="${escapedUser}'s avatar" ${clickHandler}>${char}</div>`;
    }
  };

  const compressAndProcessAvatar = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const TARGET_SIZE = 256;
          canvas.width = TARGET_SIZE;
          canvas.height = TARGET_SIZE;
          const ctx = canvas.getContext('2d');

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          const minDim = Math.min(img.width, img.height);
          const startX = (img.width - minDim) / 2;
          const startY = (img.height - minDim) / 2;

          ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, TARGET_SIZE, TARGET_SIZE);

          canvas.toBlob((blob) => {
            if (blob) {
              resolve(blob);
            } else {
              canvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.84);
            }
          }, 'image/webp', 0.84);
        };
        img.onerror = () => reject(new Error('Failed to load image.'));
        img.src = event.target.result;
      };
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  };

  async function uploadToCloudinary(blob, resourceType = 'video') {
    const formData = new FormData();
    formData.append('file', blob);
    formData.append('upload_preset', 'schat_uploads');
    
    try {
      const response = await fetch(`https://api.cloudinary.com/v1_1/tigv7xfy/${resourceType}/upload`, {
        method: 'POST',
        body: formData
      });
      if (!response.ok) throw new Error('Cloudinary upload failed');
      const data = await response.json();
      return data.secure_url;
    } catch (err) {
      console.error('Upload Error:', err);
      return null;
    }
  }

  // Application State
  let authToken = localStorage.getItem('schat_token') || null;
  let currentUser = null;
  try {
    const rawUser = localStorage.getItem('schat_user');
    currentUser = rawUser ? JSON.parse(rawUser) : null;
  } catch (e) {
    console.warn('Failed to parse cached user:', e);
    currentUser = null;
  }
  let currentTheme = localStorage.getItem('schat_theme') || 'dark';
  let myMutedChats = [];
  let activeRecipient = 'empty'; // 'empty' = Privacy Standby Screen, null = Global Channel, { id, username, avatar } = Direct Message // 'empty' = Welcome Screen, null = Global Channel, { id, username, avatar } = Direct Message
  let activeReply = null; // null or { id, username, text }
  let unreadCounts = {};
  let totalUnreadDM = 0;
  let isPrivacyBlurActive = false;
  let isWSAuthenticated = false;
  // Keep each send until the server echoes its ID, even across socket changes.
  const pendingSends = new Map();
  let historyVersion = 0;
  let liveDuringHistory = null;
  let sessionGeneration = 0;
  const flushOutboundQueue = () => {
    if (!ws || ws.readyState !== WebSocket.OPEN || !isWSAuthenticated) return;
    for (const entry of pendingSends.values()) {
      if (entry.failed || entry.socket === ws) continue;
      if (entry.deadline <= Date.now()) {
        pendingSends.delete(entry.payload.client_temp_id);
        removeMessageFromDOM(entry.payload.client_temp_id);
        showAlert('A timed message expired before confirmation.', 'error');
        continue;
      }
      try {
        ws.send(JSON.stringify(entry.payload));
        if (!entry.deadline && entry.payload.timer_seconds) {
          entry.deadline = Date.now() + entry.payload.timer_seconds * 1000;
          const id = entry.payload.client_temp_id;
          entry.expiry = setTimeout(() => {
            if (pendingSends.get(id) !== entry) return;
            confirmSend(id);
            removeMessageFromDOM(id);
          }, entry.payload.timer_seconds * 1000);
        }
        entry.socket = ws;
        clearTimeout(entry.timeout);
        entry.timeout = setTimeout(() => failSend(entry.payload.client_temp_id, 'No confirmation'), 20000);
      } catch {
        ws.close();
        break;
      }
    }
  };
  const queueSend = payload => {
    payload.client_temp_id ||= crypto.randomUUID();
    pendingSends.set(payload.client_temp_id, { payload, created: new Date().toISOString() });
    flushOutboundQueue();
    connectWebSocket();
  };
  const confirmSend = id => {
    clearTimeout(pendingSends.get(id)?.timeout);
    clearTimeout(pendingSends.get(id)?.expiry);
    pendingSends.delete(id);
  };

  const renderPending = entry => {
    const { payload, created } = entry;
    if (!currentUser || activeRecipient === 'empty' ||
        Number(payload.recipient_id) !== Number(activeRecipient?.id || 0)) return;
    const id = payload.client_temp_id;
    renderMessage({ ...payload, id, created_at: created, user_id: currentUser.id,
      username: currentUser.username, avatar: currentUser.avatar, status: 'sending' },
      { animateEnter: false });
    const card = messagesFeed.querySelector(`[data-msg-id="${id}"]`);
    if (!card || !entry.failed || card.querySelector('.send-failure')) return;
    card.classList.remove('msg-sending');
    card.querySelector('.msg-status-icon').hidden = true;
    const actions = document.createElement('div');
    actions.className = 'send-failure';
    actions.innerHTML = '<span role="status"></span><button type="button">Retry</button><button type="button">Discard</button>';
    actions.firstChild.textContent = entry.failed;
    const [retry, discard] = actions.querySelectorAll('button');
    retry.onclick = () => {
      if (pendingSends.get(id) !== entry) return;
      entry.failed = null;
      entry.socket = null;
      actions.remove();
      card.classList.add('msg-sending');
      card.querySelector('.msg-status-icon').hidden = false;
      flushOutboundQueue();
      connectWebSocket();
    };
    discard.onclick = () => {
      confirmSend(id);
      card.remove();
    };
    card.querySelector('.msg-body').append(actions);
    if (card === messagesFeed.lastElementChild) scrollToBottom();
  };

  const failSend = (id, reason) => {
    const entry = pendingSends.get(id);
    if (!entry) return;
    clearTimeout(entry.timeout);
    entry.failed = reason;
    renderPending(entry);
  };
  let deferredPrompt = null;
  let ws = null;
  let pingInterval = null;
  let selectedAvatar = '/avatars/cosmic-astronaut.svg';
  let soundEnabled = true;
  let typingTimeout = null;
  let isSendingTyping = false;
  let allRegisteredUsers = [];
  // Active Sessions & Privacy Contacts State
  let acceptedContacts = [];
  let incomingContactRequests = [];
  let outgoingContactRequests = [];

  let onlineUserIds = new Set();
  let chattedUserIds = new Set();
  let lastRenderedDate = null;

  document.documentElement.setAttribute('data-theme', currentTheme);

  MotionFX.boot();

  // Register PWA Service Worker (Safe non-looping registration)
  if ('serviceWorker' in navigator) {
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').then((reg) => {
        console.log('⚡ PWA ServiceWorker registered successfully:', reg.scope);
      }).catch((err) => {
        console.error('ServiceWorker registration failed:', err);
      });
    });
  }

  // Helper functions for showing/hiding elements with both style.display and classList
  const showElement = (el) => {
    if (!el) return;
    el.style.display = '';
    el.classList.remove('hidden');
  };

  const hideElement = (el) => {
    if (!el) return;
    el.style.display = 'none';
    el.classList.add('hidden');
  };

  // Universal Top-Down Keyboard Escape Controller (Accessibility & Speed)
  const handleUniversalEscape = () => {
    // 1. Fullscreen Image Lightbox
    const imgLightbox = document.getElementById('imageLightbox');
    if (imgLightbox && !imgLightbox.classList.contains('hidden') && imgLightbox.style.display !== 'none') {
      imgLightbox.classList.add('hidden');
      const lbImg = document.getElementById('lightboxImg');
      if (lbImg) setTimeout(() => { lbImg.src = ''; }, 300);
      return true;
    }

    // 2. Avatar Preview Lightbox
    const avModal = document.getElementById('avatarLightboxModal');
    if (avModal && !avModal.classList.contains('hidden') && avModal.style.display !== 'none') {
      if (typeof window.hideAvatarLightbox === 'function') {
        window.hideAvatarLightbox();
      } else {
        hideElement(avModal);
      }
      return true;
    }

    // 3. Message Context Menu
    const msgCtx = document.getElementById('msgContextMenu');
    if (msgCtx && !msgCtx.classList.contains('hidden') && msgCtx.style.display !== 'none') {
      if (typeof closeMessageContextMenu === 'function') {
        closeMessageContextMenu();
      } else {
        hideElement(msgCtx);
      }
      return true;
    }

    // 4. Channel Context Menu
    const chCtx = document.getElementById('channelContextMenu');
    if (chCtx && !chCtx.classList.contains('hidden') && chCtx.style.display !== 'none') {
      if (typeof closeChannelContextMenu === 'function') {
        closeChannelContextMenu();
      } else {
        hideElement(chCtx);
      }
      return true;
    }

    // 5. Attachment Menu Dropdown
    const attDrop = document.getElementById('attachDropdown');
    if (attDrop && !attDrop.classList.contains('hidden') && attDrop.style.display !== 'none') {
      attDrop.classList.add('hidden');
      return true;
    }

    // 6. Emoji Picker
    const emojiP = document.getElementById('emojiPicker');
    if (emojiP && !emojiP.classList.contains('hidden') && emojiP.style.display !== 'none') {
      emojiP.classList.add('hidden');
      return true;
    }

    // 7. Active Reply Quoting Banner
    const replyBar = document.getElementById('replyPreviewBar');
    const isReplyVisible = replyBar && !replyBar.classList.contains('hidden') && replyBar.style.display !== 'none';
    if ((typeof activeReply !== 'undefined' && activeReply) || isReplyVisible) {
      if (typeof setReplyState === 'function') {
        setReplyState(null);
      } else if (replyBar) {
        replyBar.style.display = 'none';
        replyBar.classList.add('hidden');
      }
      return true;
    }

    // 8. Options Menu Dropdown
    const optDrop = document.getElementById('optionsDropdown');
    if (optDrop && !optDrop.classList.contains('hidden') && optDrop.style.display !== 'none') {
      if (typeof closeOptionsDropdown === 'function') {
        closeOptionsDropdown();
      } else {
        hideElement(optDrop);
      }
      return true;
    }

    // 9. Profile & Settings Hub Modal
    const profModal = document.getElementById('profileModal');
    if (profModal && !profModal.classList.contains('hidden') && profModal.style.display !== 'none') {
      if (typeof closeProfileModal === 'function') {
        closeProfileModal();
      } else {
        hideElement(profModal);
      }
      return true;
    }

    // 10. Language Switcher Modal
    const langModalEl = document.getElementById('langModal');
    if (langModalEl && !langModalEl.classList.contains('hidden') && langModalEl.style.display !== 'none') {
      hideElement(langModalEl);
      return true;
    }

    // 11. About & Information Modal
    const aboutModalEl = document.getElementById('aboutModal');
    if (aboutModalEl && !aboutModalEl.classList.contains('hidden') && aboutModalEl.style.display !== 'none') {
      if (typeof closeAboutModal === 'function') {
        closeAboutModal();
      } else {
        hideElement(aboutModalEl);
      }
      return true;
    }

    // 12. Avatar Cropper Modal
    const cropModal = document.getElementById('avatarCropperModal');
    if (cropModal && !cropModal.classList.contains('hidden') && cropModal.style.display !== 'none') {
      hideElement(cropModal);
      return true;
    }

    // 13. If message input is currently focused, blur it cleanly
    const msgInp = document.getElementById('messageInput');
    if (document.activeElement === msgInp) {
      msgInp.blur();
      return true;
    }

    return false;
  };

  // Keyboard Shortcuts (Accessibility & Speed)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      if (filterInput) filterInput.focus();
    }
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      handleUniversalEscape();
    }
  });

  // DOM Elements
  const pwaInstallBtn = document.getElementById('pwaInstallBtn');
  const dropdownPwaBtn = document.getElementById('dropdownPwaBtn');

  const isAndroid = /Android/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  
  if (isAndroid && !isStandalone) {
    if (pwaInstallBtn) {
      pwaInstallBtn.classList.remove('hidden');
      const label = pwaInstallBtn.querySelector('.context-label');
      if (label) label.textContent = 'Download Android App';
    }
    if (dropdownPwaBtn) {
      dropdownPwaBtn.classList.remove('hidden');
      dropdownPwaBtn.innerHTML = '🤖 <span style="margin-left:8px">Download Android App</span>';
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!isAndroid && !isStandalone) {
      if (pwaInstallBtn) pwaInstallBtn.classList.remove('hidden');
      if (dropdownPwaBtn) dropdownPwaBtn.classList.remove('hidden');
    }
  });

  const triggerPwaInstall = async () => {
    if (isAndroid) {
      if (confirm('For the absolute best experience on Android, please install our native Android App. Would you like to download the official APK now?')) {
        window.location.href = 'https://github.com/shreyashdwivedi36/schat-app/releases/download/v1.0.0/SChat.apk';
      }
      return;
    }
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User PWA Install outcome: ${outcome}`);
    deferredPrompt = null;
    if (pwaInstallBtn) pwaInstallBtn.classList.add('hidden');
    if (dropdownPwaBtn) dropdownPwaBtn.classList.add('hidden');
  };

  if (pwaInstallBtn) pwaInstallBtn.addEventListener('click', triggerPwaInstall);
  if (dropdownPwaBtn) dropdownPwaBtn.addEventListener('click', () => {
    triggerPwaInstall();
    closeOptionsDropdown();
  });

  const authView = document.getElementById('authView');
  const chatView = document.getElementById('chatView');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const authAlert = document.getElementById('authAlert');

  const switchToRegisterBtn = document.getElementById('switchToRegister');
  const switchToLoginBtn = document.getElementById('switchToLogin');
  const avatarPicker = document.getElementById('avatarPicker');

  const myAvatarEl = document.getElementById('myAvatar');
  const myUsernameEl = document.getElementById('myUsername');
  const myBioEl = document.getElementById('myBio');
  const msgAudio = document.getElementById('msgAudio');
  if (msgAudio) msgAudio.volume = 0.3;

  // ==========================================
  // SUPER ADMIN GOD MODE LOGIC
  // ==========================================
  const adminBtn = document.getElementById('adminBtn');
  const adminModal = document.getElementById('adminModal');
  const closeAdminModal = document.getElementById('closeAdminModal');
  const adminUserList = document.getElementById('adminUserList');
  const adminAnnounceBtn = document.getElementById('adminAnnounceBtn');
  const adminAnnounceInput = document.getElementById('adminAnnounceInput');

  if (adminBtn && adminModal) {
    adminBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!currentUser || currentUser.role !== 'super_admin') {
        adminModal.style.display = 'none';
        adminModal.classList.add('hidden');
        return;
      }
      adminModal.style.display = '';
      adminModal.classList.remove('hidden');
      const card = adminModal.querySelector('.modal-card');
      if (card) MotionFX.popIn(card);
      await fetchAdminUsers();
    });

    closeAdminModal.addEventListener('click', () => {
      adminModal.style.display = 'none';
      adminModal.classList.add('hidden');
    });

    adminAnnounceBtn.addEventListener('click', async () => {
      const message = adminAnnounceInput.value.trim();
      if (!message) return;
      
      try {
        const res = await fetch('/api/admin/announce', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
          body: JSON.stringify({ message })
        });
        if (res.ok) {
          adminAnnounceInput.value = '';
          
          // Beautiful animated success modal for the admin
          const overlay = document.createElement('div');
          overlay.style.position = 'fixed';
          overlay.style.top = '0'; overlay.style.left = '0';
          overlay.style.width = '100vw'; overlay.style.height = '100vh';
          overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.6)';
          overlay.style.backdropFilter = 'blur(5px)';
          overlay.style.display = 'flex';
          overlay.style.alignItems = 'center';
          overlay.style.justifyContent = 'center';
          overlay.style.zIndex = '999999';
          
          const modal = document.createElement('div');
          modal.style.background = 'var(--panel-bg)';
          modal.style.padding = '30px 40px';
          modal.style.borderRadius = '20px';
          modal.style.border = '1px solid rgba(16, 185, 129, 0.3)';
          modal.style.boxShadow = '0 20px 40px rgba(0,0,0,0.4), 0 0 30px rgba(16, 185, 129, 0.15)';
          modal.style.textAlign = 'center';
          
          modal.innerHTML = `
            <div style="font-size: 3.5rem; margin-bottom: 10px; line-height: 1;">✨</div>
            <h2 style="font-size: 1.3rem; font-weight: 800; color: var(--text-main); margin-bottom: 8px;">Broadcast Sent</h2>
            <p style="font-size: 0.95rem; color: var(--text-muted);">Your message is now echoing across all active sessions.</p>
          `;
          
          overlay.appendChild(modal);
          document.body.appendChild(overlay);
          if (window.MotionFX) window.MotionFX.popIn(modal);
          
          setTimeout(() => {
            if (window.MotionFX) {
              window.MotionFX.exit(modal, { scale: 0.9 }).then(() => overlay.remove());
            } else {
              overlay.remove();
            }
          }, 2500);

        } else {
          const err = await res.json();
          alert(err.error || 'Failed to send broadcast');
        }
      } catch (e) {
        showAlert('Network error', 'error');
      }
    });
  }

  let currentAdminFilter = 'all';
  let loadedAdminUsers = [];

  function setupAdminFilterButtons() {
    document.querySelectorAll('[data-admin-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-admin-filter]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentAdminFilter = btn.dataset.adminFilter;
        renderAdminUsersList();
      });
    });
  }

  function renderAdminUsersList() {
    if (!adminUserList) return;
    
    const countAll = loadedAdminUsers.length;
    const countSuspended = loadedAdminUsers.filter(u => Number(u.is_banned) === 1 || u.is_banned === true || u.is_banned === '1').length;
    const countActive = countAll - countSuspended;

    const elAll = document.getElementById('countAll');
    const elActive = document.getElementById('countActive');
    const elSuspended = document.getElementById('countSuspended');
    if (elAll) elAll.textContent = countAll;
    if (elActive) elActive.textContent = countActive;
    if (elSuspended) elSuspended.textContent = countSuspended;

    let filtered = loadedAdminUsers;
    if (currentAdminFilter === 'active') {
      filtered = loadedAdminUsers.filter(u => !(Number(u.is_banned) === 1 || u.is_banned === true || u.is_banned === '1'));
    } else if (currentAdminFilter === 'suspended') {
      filtered = loadedAdminUsers.filter(u => Number(u.is_banned) === 1 || u.is_banned === true || u.is_banned === '1');
    }

    if (filtered.length === 0) {
      adminUserList.innerHTML = `<div style="text-align:center; padding: 1.5rem; color: var(--text-muted);">No ${currentAdminFilter === 'all' ? '' : currentAdminFilter} users found.</div>`;
      return;
    }

    adminUserList.innerHTML = filtered.map(u => {
      const isBanned = Boolean(Number(u.is_banned) === 1 || u.is_banned === true || u.is_banned === '1');
      const isSuperAdmin = (u.username || '').toLowerCase() === 'admin';

      const statusBadge = isBanned 
        ? '<span class="admin-status-badge banned">Suspended</span>' 
        : '<span class="admin-status-badge active">Active</span>';
      
      let actionBtn = '';
      if (isSuperAdmin) {
        actionBtn = '<span style="font-size: 0.75rem; color: var(--primary-accent); font-weight: 700;">Super Admin</span>';
      } else if (isBanned) {
        actionBtn = `<button type="button" class="unban-btn" onclick="unbanUser(${u.id}, '${escapeHtml(u.username)}')">Unban User</button>`;
      } else {
        actionBtn = `<button type="button" class="ban-btn" onclick="banUser(${u.id}, '${escapeHtml(u.username)}')">Ban User</button>`;
      }

      return `
        <div class="admin-user-item ${isBanned ? 'is-banned-card' : ''}">
          <div class="admin-user-info">
            <div class="avatar">${renderAvatarHTML(u.avatar, u.username, "", `openAvatarLightboxById(${u.id})`)}</div>
            <div>
              <div style="font-weight: 600; display: flex; align-items: center; gap: 8px;">
                ${escapeHtml(u.username)}
                ${statusBadge}
              </div>
              <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(u.email || '')} | ID: ${u.id}</div>
            </div>
          </div>
          <div class="admin-user-actions">
            ${actionBtn}
          </div>
        </div>
      `;
    }).join('');
  }

  async function fetchAdminUsers() {
    if (!adminUserList) return;
    adminUserList.innerHTML = '<div style="text-align:center; padding: 1rem; color: var(--text-muted);">Loading users...</div>';
    try {
      setupAdminFilterButtons();
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        loadedAdminUsers = await res.json() || [];
        renderAdminUsersList();
      } else {
        adminUserList.innerHTML = '<div style="color: #ef4444; text-align:center; padding: 1rem;">Failed to load users</div>';
      }
    } catch (e) {
      adminUserList.innerHTML = '<div style="color: #ef4444; text-align:center; padding: 1rem;">Network error</div>';
    }
  }

  window.banUser = async (userId, username) => {
    if (!confirm(`Are you sure you want to SUSPEND and BAN @${username} (ID: ${userId})? They will be immediately disconnected and prevented from logging in.`)) return;
    
    try {
      const res = await fetch(`/api/admin/users/${userId}/ban`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showAlert(`@${username} has been suspended.`, 'success');
        // Update local object immediately for instant response
        const target = loadedAdminUsers.find(u => Number(u.id) === Number(userId));
        if (target) target.is_banned = 1;
        renderAdminUsersList();
        fetchAdminUsers();
      } else {
        const err = await res.json();
        showAlert(err.error || 'Failed to ban user', 'error');
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

  window.unbanUser = async (userId, username) => {
    if (!confirm(`Do you want to UNBAN and restore access for @${username} (ID: ${userId})?`)) return;
    
    try {
      const res = await fetch(`/api/admin/users/${userId}/unban`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showAlert(`@${username} access has been restored.`, 'success');
        // Update local object immediately for instant response
        const target = loadedAdminUsers.find(u => Number(u.id) === Number(userId));
        if (target) target.is_banned = 0;
        renderAdminUsersList();
        fetchAdminUsers();
      } else {
        const err = await res.json();
        showAlert(err.error || 'Failed to unban user', 'error');
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

  // ==========================================
  // ADMINISTRATION & OPERATIONS CONSOLE CONTROLLER
  // ==========================================
  let adminMatrixUsers = [];
  let adminMatrixFilter = 'all';
  let adminGlobalMessages = [];
  let adminConsoleInitialized = false;

  const showAdminCommandCenter = () => {
    document.body.classList.add('admin-mode');
    const bottomPillNav = document.getElementById('bottomPillNav');
    if (bottomPillNav) bottomPillNav.style.display = 'none';

    // Hide auth and chat root views
    if (authView) authView.classList.add('hidden');
    if (chatView) chatView.classList.add('hidden');
    document.querySelectorAll('.app-view').forEach(v => {
      if (v.id !== 'adminCommandView') v.classList.remove('active');
    });

    const adminCommandView = document.getElementById('adminCommandView');
    if (adminCommandView) {
      adminCommandView.classList.remove('hidden');
      adminCommandView.classList.add('active');
    }

    if (!adminConsoleInitialized) {
      setupAdminConsoleHandlers();
      adminConsoleInitialized = true;
    }

    refreshAdminConsoleData();
    fetchAdminGlobalMessages();
  };

  const setupAdminConsoleHandlers = () => {
    const logoutBtn = document.getElementById('adminConsoleLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', performLogout);
    }

    const broadcastInput = document.getElementById('adminConsoleBroadcastInput');
    const broadcastBtn = document.getElementById('adminConsoleBroadcastBtn');
    if (broadcastBtn && broadcastInput) {
      const dispatchBroadcast = async () => {
        const message = broadcastInput.value.trim();
        if (!message) return;
        broadcastBtn.disabled = true;
        try {
          const res = await fetch('/api/admin/announce', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ message })
          });
          if (res.ok) {
            broadcastInput.value = '';
            showAppToast('System announcement broadcasted successfully.', 'success');
          } else {
            const err = await res.json();
            showAppToast(err.error || 'Failed to send announcement.', 'error');
          }
        } catch (e) {
          showAppToast('Network error dispatching announcement.', 'error');
        } finally {
          broadcastBtn.disabled = false;
        }
      };

      broadcastBtn.addEventListener('click', dispatchBroadcast);
      broadcastInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          dispatchBroadcast();
        }
      });
    }

    const refreshChatBtn = document.getElementById('adminRefreshChatBtn');
    if (refreshChatBtn) {
      refreshChatBtn.addEventListener('click', () => {
        fetchAdminGlobalMessages();
        showAppToast('Global chat feed reloaded.', 'info');
      });
    }

    const chatSearchInput = document.getElementById('adminChatSearchInput');
    if (chatSearchInput) {
      chatSearchInput.addEventListener('input', () => {
        renderAdminGlobalMessages();
      });
    }

    const filterPills = document.querySelectorAll('[data-admin-matrix-filter]');
    filterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        filterPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        adminMatrixFilter = pill.dataset.adminMatrixFilter || 'all';
        renderAdminMatrixUsers();
      });
    });

    const searchInput = document.getElementById('adminConsoleSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        renderAdminMatrixUsers();
      });
    }
  };

  const fetchAdminGlobalMessages = async () => {
    if (!authToken || !currentUser || currentUser.role !== 'super_admin') return;
    const listEl = document.getElementById('adminGlobalChatList');
    try {
      const res = await fetch('/api/messages', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        adminGlobalMessages = (data.messages || []).slice().reverse();
        renderAdminGlobalMessages();
      } else {
        if (listEl) listEl.innerHTML = `<div class="admin-chat-feed-empty">Unable to load messages.</div>`;
      }
    } catch (e) {
      console.error('Failed to fetch admin global messages:', e);
      if (listEl) listEl.innerHTML = `<div class="admin-chat-feed-empty">Unable to load messages. Please try again.</div>`;
    }
  };

  const renderAdminGlobalMessages = () => {
    const container = document.getElementById('adminGlobalChatList');
    if (!container) return;

    const searchInput = document.getElementById('adminChatSearchInput');
    const query = (searchInput?.value || '').toLowerCase().trim();

    let filtered = adminGlobalMessages.filter(m => {
      if (!query) return true;
      const matchAuthor = (m.username || '').toLowerCase().includes(query);
      const matchText = (m.content || '').toLowerCase().includes(query);
      const matchId = String(m.id || '').includes(query);
      return matchAuthor || matchText || matchId;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="admin-chat-feed-empty">${query ? 'No matching messages found.' : 'No messages in global chat yet.'}</div>`;
      return;
    }

    container.innerHTML = filtered.map(m => {
      const timeStr = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      return `
        <div class="admin-chat-feed-item" data-admin-msg-id="${m.id}">
          <div class="admin-chat-item-main">
            <div class="admin-chat-avatar">
              ${renderAvatarHTML(m.avatar, m.username, "no-hover")}
            </div>
            <div class="admin-chat-content-wrap">
              <div class="admin-chat-author-line">
                <span class="admin-chat-username">@${escapeHtml(m.username)}</span>
                <span class="admin-chat-uid">ID: ${m.user_id}</span>
                <span class="admin-chat-time">${timeStr}</span>
              </div>
              <div class="admin-chat-text">${escapeHtml(m.content || '')}</div>
            </div>
          </div>
          <button type="button" class="admin-chat-del-btn" onclick="window.adminDeleteGlobalMessage(${m.id})" title="Delete message">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
            <span>Delete</span>
          </button>
        </div>
      `;
    }).join('');
  };

  window.adminDeleteGlobalMessage = async (messageId) => {
    if (!confirm(`Are you sure you want to delete message #${messageId} from global chat?`)) return;

    try {
      const res = await fetch(`/api/messages/${messageId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showAppToast(`Message #${messageId} removed.`, 'success');
        adminGlobalMessages = adminGlobalMessages.filter(m => Number(m.id) !== Number(messageId));
        const itemEl = document.querySelector(`.admin-chat-feed-item[data-admin-msg-id="${messageId}"]`);
        if (itemEl) itemEl.remove();
        if (adminGlobalMessages.length === 0) renderAdminGlobalMessages();
      } else {
        const err = await res.json();
        showAppToast(err.error || 'Failed to delete message.', 'error');
      }
    } catch(e) {
      showAppToast('Network error deleting message.', 'error');
    }
  };

  const refreshAdminConsoleData = async () => {
    if (!authToken || !currentUser || currentUser.role !== 'super_admin') return;

    try {
      const healthRes = await fetch('/api/health');
      if (healthRes.ok) {
        const health = await healthRes.json();
        const engineStatusEl = document.getElementById('adminStatEngineStatus');
        if (engineStatusEl) engineStatusEl.textContent = health.database === 'connected' ? 'Operational' : 'Degraded';
      }
    } catch(e) {}

    try {
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        adminMatrixUsers = await res.json() || [];
        updateAdminTelemetryMetrics();
        renderAdminMatrixUsers();
      }
    } catch(e) {
      console.error('Failed to fetch users:', e);
    }
  };

  const updateAdminTelemetryMetrics = () => {
    const total = adminMatrixUsers.length;
    const suspended = adminMatrixUsers.filter(u => Number(u.is_banned) === 1 || u.is_banned === true).length;
    const active = total - suspended;

    const elTotal = document.getElementById('adminStatTotalUsers');
    const elActive = document.getElementById('adminStatActiveUsers');
    const elSuspended = document.getElementById('adminStatSuspendedUsers');

    if (elTotal) elTotal.textContent = total;
    if (elActive) elActive.textContent = active;
    if (elSuspended) elSuspended.textContent = suspended;

    const countAll = document.getElementById('adminFilterCountAll');
    const countActive = document.getElementById('adminFilterCountActive');
    const countSuspended = document.getElementById('adminFilterCountSuspended');

    if (countAll) countAll.textContent = total;
    if (countActive) countActive.textContent = active;
    if (countSuspended) countSuspended.textContent = suspended;
  };

  const renderAdminMatrixUsers = () => {
    const container = document.getElementById('adminConsoleUserList');
    if (!container) return;

    const searchInput = document.getElementById('adminConsoleSearchInput');
    const query = (searchInput?.value || '').toLowerCase().trim();

    let filtered = adminMatrixUsers.filter(u => {
      const isBanned = Number(u.is_banned) === 1 || u.is_banned === true;
      if (adminMatrixFilter === 'active' && isBanned) return false;
      if (adminMatrixFilter === 'suspended' && !isBanned) return false;
      if (query) {
        const matchName = (u.username || '').toLowerCase().includes(query);
        const matchEmail = (u.email || '').toLowerCase().includes(query);
        const matchId = String(u.id).includes(query);
        return matchName || matchEmail || matchId;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="admin-matrix-empty" style="text-align:center; padding: 2.5rem 1rem; color: #94a3b8; font-size: 0.88rem;">No matching user accounts found.</div>`;
      return;
    }

    container.innerHTML = filtered.map(u => {
      const isBanned = Number(u.is_banned) === 1 || u.is_banned === true;
      const isSuperAdmin = (u.username || '').toLowerCase() === 'admin' || u.role === 'super_admin';

      const statusBadge = isBanned
        ? '<span class="admin-matrix-badge suspended">Suspended</span>'
        : '<span class="admin-matrix-badge active">Active</span>';

      let actionHtml = '';
      if (isSuperAdmin) {
        actionHtml = '<span class="admin-matrix-role-tag">System Administrator</span>';
      } else if (isBanned) {
        actionHtml = `<button type="button" class="btn-action-unban" onclick="window.adminMatrixUnban(${u.id}, '${escapeHtml(u.username)}')">Reinstate User</button>`;
      } else {
        actionHtml = `<button type="button" class="btn-action-ban" onclick="window.adminMatrixBan(${u.id}, '${escapeHtml(u.username)}')">Suspend User</button>`;
      }

      return `
        <div class="admin-matrix-user-row ${isBanned ? 'is-suspended' : ''}">
          <div class="admin-user-cell-meta">
            <div class="avatar">${renderAvatarHTML(u.avatar, u.username, "no-hover")}</div>
            <div class="user-details">
              <div class="user-handle-row">
                <span class="user-handle">@${escapeHtml(u.username)}</span>
                ${statusBadge}
              </div>
              <div class="user-telemetry-sub">ID: ${u.id} • ${escapeHtml(u.email || 'No email')}</div>
            </div>
          </div>
          <div class="admin-user-cell-action">
            ${actionHtml}
          </div>
        </div>
      `;
    }).join('');
  };

  window.adminMatrixBan = async (userId, username) => {
    if (!confirm(`Are you sure you want to suspend @${username} (ID: ${userId})? They will be logged out and access revoked.`)) return;

    try {
      const res = await fetch(`/api/admin/users/${userId}/ban`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showAppToast(`@${username} account suspended.`, 'success');
        const target = adminMatrixUsers.find(u => Number(u.id) === Number(userId));
        if (target) target.is_banned = 1;
        updateAdminTelemetryMetrics();
        renderAdminMatrixUsers();
        refreshAdminConsoleData();
      } else {
        const err = await res.json();
        showAppToast(err.error || 'Failed to suspend user.', 'error');
      }
    } catch(e) {
      showAppToast('Network error executing suspension.', 'error');
    }
  };

  window.adminMatrixUnban = async (userId, username) => {
    if (!confirm(`Reinstate full platform access for @${username} (ID: ${userId})?`)) return;

    try {
      const res = await fetch(`/api/admin/users/${userId}/unban`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showAppToast(`@${username} account reinstated.`, 'success');
        const target = adminMatrixUsers.find(u => Number(u.id) === Number(userId));
        if (target) target.is_banned = 0;
        updateAdminTelemetryMetrics();
        renderAdminMatrixUsers();
        refreshAdminConsoleData();
      } else {
        const err = await res.json();
        showAppToast(err.error || 'Failed to reinstate access.', 'error');
      }
    } catch(e) {
      showAppToast('Network error reinstating access.', 'error');
    }
  };

  const logoutBtn = document.getElementById('logoutBtn');
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const themeModeBtn = document.getElementById('themeModeBtn');
  const headerThemeBtn = document.getElementById('headerThemeBtn');

  const chatSidebar = document.getElementById('chatSidebar');
  const sidebarOverlay = document.getElementById('sidebarOverlay');
  const mobileSidebarToggle = document.getElementById('mobileSidebarToggle');
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');

  const globalChannelBtn = document.getElementById('globalChannelBtn');
  const onlineCountBadge = document.getElementById('onlineCountBadge');
  const onlineUsersList = document.getElementById('onlineUsersList');
  const filterInput = document.getElementById('filterInput');

  const roomAvatar = document.getElementById('roomAvatar');
  const roomTitle = document.getElementById('roomTitle');
  const roomSubtitle = document.getElementById('roomSubtitle');
  const welcomeTitle = document.getElementById('welcomeTitle');
  const welcomeSubtitle = document.getElementById('welcomeSubtitle');
  const headerRemoveContactBtn = document.getElementById('headerRemoveContactBtn');

  const messagesFeed = document.getElementById('messagesFeed');
  const typingBanner = document.getElementById('typingBanner');
  const typingText = document.getElementById('typingText');

  const pinnedBanner = document.getElementById('pinnedBanner');
  const pinnedTextSnippet = document.getElementById('pinnedTextSnippet');
  const unpinBtn = document.getElementById('unpinBtn');
  const exportChatBtn = document.getElementById('exportChatBtn');

  const privacyBlurBtn = document.getElementById('privacyBlurBtn');
  const timerSelect = document.getElementById('timerSelect');

  const replyPreviewBar = document.getElementById('replyPreviewBar');
  const replyUserLabel = document.getElementById('replyUserLabel');
  const replyTextSnippet = document.getElementById('replyTextSnippet');
  const cancelReplyBtn = document.getElementById('cancelReplyBtn');

  const messageForm = document.getElementById('messageForm');
  const messageInput = document.getElementById('messageInput');
  const emojiBtn = document.getElementById('emojiBtn');
  const emojiPicker = document.getElementById('emojiPicker');

  // Modals & Liquid Glass Options Dropdown
  const aboutModal = document.getElementById('aboutModal');
  const closeAboutBtn = document.getElementById('closeAboutBtn');
  const authAboutBtn = document.getElementById('authAboutBtn');
  const sidebarAboutBtn = document.getElementById('sidebarAboutBtn');
  const headerAboutBtn = document.getElementById('headerAboutBtn');
  
  const optionsMenuBtn = document.getElementById('optionsMenuBtn');
  const optionsDropdown = document.getElementById('optionsDropdown');
  const dropdownThemeBtn = document.getElementById('dropdownThemeBtn');
  const dropdownThemeIcon = document.getElementById('dropdownThemeIcon');
  const dropdownThemeValue = document.getElementById('dropdownThemeValue');
  const dropdownExportBtn = document.getElementById('dropdownExportBtn');
  const dropdownAboutBtn = document.getElementById('dropdownAboutBtn');
  const dropdownSessionsBtn = document.getElementById('dropdownSessionsBtn');

  const profileModal = document.getElementById('profileModal');
  const myProfileCard = document.getElementById('myProfileCard');
  const closeProfileBtn = document.getElementById('closeProfileBtn');
  const profileForm = document.getElementById('profileForm');
  const profileBioInput = document.getElementById('profileBioInput');

  const toggleOptionsDropdown = () => {
    if (optionsDropdown) {
      if (optionsDropdown.classList.contains('hidden')) {
        optionsDropdown.style.display = '';
        optionsDropdown.classList.remove('hidden');
        MotionFX.popIn(optionsDropdown);
      } else {
        optionsDropdown.style.display = 'none';
        optionsDropdown.classList.add('hidden');
      }
    }
  };

  const closeOptionsDropdown = () => {
    if (optionsDropdown) {
      optionsDropdown.style.display = 'none';
      optionsDropdown.classList.add('hidden');
    }
  };

  const closeChatBtn = document.getElementById('closeChatBtn');
  if (closeChatBtn) {
    closeChatBtn.addEventListener('click', () => {
      playSound('tap');
      if (typeof showAppView === 'function') {
        showAppView('hub');
      } else if (typeof switchChatTab === 'function') {
        switchChatTab('empty');
      }
    });
  }

  if (optionsMenuBtn) optionsMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleOptionsDropdown();
  });

  document.addEventListener('click', (e) => {
    if (optionsDropdown && !optionsDropdown.contains(e.target) && e.target !== optionsMenuBtn) {
      closeOptionsDropdown();
    }
  });

  const openAboutModal = () => {
    if (!aboutModal) return;
    if (window.innerWidth <= 768 && typeof closeSidebar === 'function') {
      closeSidebar();
    }
    aboutModal.style.display = '';
    aboutModal.classList.remove('hidden');
    const card = aboutModal.querySelector('.modal-card');
    if (card) MotionFX.popIn(card);
  };
  const closeAboutModal = () => { if (aboutModal) { aboutModal.style.display = 'none'; aboutModal.classList.add('hidden'); } };

  
  // ==========================================
  // PROFILE SETTINGS TAB CONTROLLER
  // ==========================================
  const profileTabBtns = document.querySelectorAll('.settings-tab-btn');
  const profileTabPanels = {
    general: document.getElementById('tabGeneralPanel'),
    security: document.getElementById('tabSecurityPanel'),
    sessions: document.getElementById('tabSessionsPanel')
  };

  profileTabBtns.forEach(btn => {
    btn.setAttribute('aria-controls', profileTabPanels[btn.dataset.tab].id);
    btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      profileTabBtns.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', String(btn === b));
      });
      btn.classList.add('active');

      Object.keys(profileTabPanels).forEach(key => {
        const panel = profileTabPanels[key];
        if (panel) {
          if (key === targetTab) {
            panel.classList.add('active');
            panel.style.display = 'block';
            if (key === 'sessions' && typeof fetchUserSessions === 'function') {
              fetchUserSessions();
            }
          } else {
            panel.classList.remove('active');
            panel.style.display = 'none';
          }
        }
      });
    });
  });

  // Staged avatar for profile editing (only saved on 'Save Changes' submit)
  let stagedAvatar = null;

  const populateSettingsView = () => {
    stagedAvatar = currentUser?.avatar || '/avatars/cosmic-astronaut.svg';

    if (profileBioInput && currentUser) profileBioInput.value = currentUser.bio || '';
    const profileHeroUsername = document.getElementById('profileHeroUsername');
    const profileHeroEmail = document.getElementById('profileHeroEmail');
    const profileAvatarPreview = document.getElementById('profileAvatarPreview');
    
    if (currentUser) {
      if (profileHeroUsername) profileHeroUsername.textContent = `@${currentUser.username}`;
      if (profileHeroEmail) profileHeroEmail.textContent = currentUser.email || '';
      if (profileAvatarPreview) profileAvatarPreview.innerHTML = renderAvatarHTML(stagedAvatar, currentUser.username, 'no-hover');
    }

    // Highlight active preset avatar card ONLY IF staged avatar matches
    document.querySelectorAll('.preset-avatar-card').forEach(card => {
      if (card.dataset.avatarUrl && card.dataset.avatarUrl === stagedAvatar) {
        card.classList.add('active');
      } else {
        card.classList.remove('active');
      }
    });

    const pwdAlertEl = document.getElementById('pwdAlert');
    const changeCurrPwdEl = document.getElementById('changeCurrentPwd');
    const changeNewPwdEl = document.getElementById('changeNewPwd');
    if (pwdAlertEl) pwdAlertEl.classList.add('hidden');
    if (changeCurrPwdEl) changeCurrPwdEl.value = '';
    if (changeNewPwdEl) changeNewPwdEl.value = '';
    
    // Default to General tab
    const firstTab = document.querySelector('.settings-tab-btn[data-tab="general"]');
    if (firstTab) firstTab.click();

    const settingsThemeLabel = document.getElementById('settingsThemeLabel');
    if (settingsThemeLabel) {
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      settingsThemeLabel.textContent = isLight ? 'Light Mode' : 'Dark Mode';
    }
    const settingsSoundLabel = document.getElementById('settingsSoundLabel');
    if (settingsSoundLabel) {
      settingsSoundLabel.textContent = soundEnabled ? 'Enabled' : 'Muted';
    }
  };

  const openProfileModal = () => {
    if (typeof showAppView === 'function') {
      showAppView('settings');
    }
  };
  const closeProfileModal = () => {
    if (typeof showAppView === 'function') {
      showAppView('hub');
    }
  };
  window.openProfileModal = openProfileModal;
  window.closeProfileModal = closeProfileModal;

  myProfileCard?.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      myProfileCard.click();
    }
  });
  if (myProfileCard) myProfileCard.addEventListener('click', (e) => {
    if (e.target.closest('#logoutBtn')) return;
    if (e.target.closest('#myAvatar')) {
      e.stopPropagation();
      window.openAvatarLightbox(currentUser);
      return;
    }
    if (typeof showAppView === 'function') {
      showAppView('settings');
    } else {
      openProfileModal();
    }
  });
  if (closeProfileBtn) closeProfileBtn.addEventListener('click', closeProfileModal);

  // Save Profile Changes (Commits staged avatar and bio to server & database)
  if (profileForm) {
    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newBio = profileBioInput ? profileBioInput.value.trim() : (currentUser?.bio || '');
      const finalAvatar = stagedAvatar || currentUser?.avatar || '/avatars/cosmic-astronaut.svg';

      try {
        const res = await fetch('/api/me', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ bio: newBio, avatar: finalAvatar })
        });

        if (res.ok) {
          currentUser.bio = newBio;
          currentUser.avatar = finalAvatar;
          localStorage.setItem('schat_user', JSON.stringify(currentUser));
          
          if (myBioEl) myBioEl.textContent = newBio;
          const myAvatar = document.getElementById('myAvatar');
          if (myAvatar) myAvatar.innerHTML = renderAvatarHTML(finalAvatar, currentUser.username, 'no-hover');

          closeProfileModal();
          showAppToast('Changes saved successfully!', 'success');
          if (window.MotionFX) {
            MotionFX.pulseConfirm(document.getElementById('saveProfileBtn'));
            MotionFX.pulseConfirm(document.getElementById('myProfileCard'));
          }

          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'profile_update', avatar: finalAvatar, bio: newBio }));
          }
        } else {
          const err = await res.json();
          showAlert(err.error || 'Failed to save changes.', 'error');
        }
      } catch (err) {
        console.error('Save profile error:', err);
        showAlert('Error saving profile changes.', 'error');
      }
    });
  }

  // Change Password Form Submission
  const changePasswordForm = document.getElementById('changePasswordForm');
  const changeCurrentPwd = document.getElementById('changeCurrentPwd');
  const changeNewPwd = document.getElementById('changeNewPwd');
  const pwdAlert = document.getElementById('pwdAlert');

  if (changePasswordForm) {
    changePasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = changeCurrentPwd.value;
      const newPassword = changeNewPwd.value;

      if (!currentPassword || !newPassword) return;

      if (newPassword.length < 6) {
        if (pwdAlert) {
          pwdAlert.className = 'alert-banner error';
          pwdAlert.textContent = 'New password must be at least 6 characters long.';
          showElement(pwdAlert);
        }
        return;
      }

      const pwdSubmitBtn = changePasswordForm.querySelector('button[type="submit"]');
      const origPwdText = pwdSubmitBtn ? pwdSubmitBtn.textContent : '';
      if (pwdSubmitBtn) {
        pwdSubmitBtn.disabled = true;
        pwdSubmitBtn.textContent = 'Updating...';
      }

      try {
        const res = await fetch('/api/user/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ currentPassword, newPassword })
        });

        const data = await res.json();
        if (pwdAlert) {
          if (!res.ok) {
            pwdAlert.className = 'alert-banner error';
            pwdAlert.textContent = data.error || 'Failed to change password.';
            showElement(pwdAlert);
          } else {
            pwdAlert.className = 'alert-banner success';
            pwdAlert.textContent = data.message || 'Password changed successfully!';
            showElement(pwdAlert);
            changeCurrentPwd.value = '';
            changeNewPwd.value = '';
          }
        }
      } catch (err) {
        if (pwdAlert) {
          pwdAlert.className = 'alert-banner error';
          pwdAlert.textContent = 'Network error. Please try again.';
          showElement(pwdAlert);
        }
      } finally {
        if (pwdSubmitBtn) {
          pwdSubmitBtn.disabled = false;
          pwdSubmitBtn.textContent = origPwdText;
        }
      }
    });
  }
  if (authAboutBtn) authAboutBtn.addEventListener('click', openAboutModal);
  if (sidebarAboutBtn) sidebarAboutBtn.addEventListener('click', openAboutModal);
  if (headerAboutBtn) headerAboutBtn.addEventListener('click', openAboutModal);
  if (dropdownSessionsBtn) {
    dropdownSessionsBtn.addEventListener('click', () => {
      closeOptionsDropdown();
      if (sessionsModal) {
        showElement(sessionsModal);
        fetchUserSessions();
      }
    });
  }

  if (dropdownAboutBtn) dropdownAboutBtn.addEventListener('click', () => {
    openAboutModal();
    closeOptionsDropdown();
  });
  if (closeAboutBtn) closeAboutBtn.addEventListener('click', closeAboutModal);
  if (aboutModal) {
    aboutModal.addEventListener('click', (e) => {
      if (e.target === aboutModal) closeAboutModal();
    });
  }

  // Export Chat Functionality
  const executeExportChat = () => {
    const cards = document.querySelectorAll('.message-card');
    if (cards.length === 0) return alert('No messages to export.');

    const isDM = activeRecipient && activeRecipient !== 'empty' && activeRecipient.username;
    let exportText = `========================================\n`;
    exportText += `SChat Export: ${isDM ? 'DM with ' + activeRecipient.username : 'Global Channel'}\n`;
    exportText += `Exported At: ${new Date().toLocaleString()}\n`;
    exportText += `========================================\n\n`;

    cards.forEach(card => {
      const author = card.querySelector('.msg-author')?.textContent || 'User';
      const time = card.querySelector('.msg-time')?.textContent || '';
      const content = card.querySelector('.msg-bubble')?.textContent || '';
      exportText += `[${time}] ${author}: ${content.trim()}\n`;
    });

    const blob = new Blob([exportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SChat_Export_${isDM ? activeRecipient.username : 'Global'}_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (exportChatBtn) exportChatBtn.addEventListener('click', executeExportChat);
  if (dropdownExportBtn) dropdownExportBtn.addEventListener('click', () => {
    executeExportChat();
    closeOptionsDropdown();
  });

  // Reply Mode UI Controls
  const setReplyState = (msg) => {
    if (!msg) {
      activeReply = null;
      if (replyPreviewBar) hideElement(replyPreviewBar);
      return;
    }
    activeReply = {
      id: msg.id,
      username: msg.username || 'User',
      text: msg.content || ''
    };
    if (replyUserLabel) replyUserLabel.textContent = `Replying to @${activeReply.username}`;
    if (replyTextSnippet) replyTextSnippet.textContent = activeReply.text;
    if (replyPreviewBar) showElement(replyPreviewBar);
    messageInput.focus();
  };

  if (cancelReplyBtn) {
    cancelReplyBtn.addEventListener('click', () => setReplyState(null));
  }

  // Request Desktop Notification Permission
  const requestNotificationPermission = () => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  };

  const showDesktopNotification = async (senderName, messageText) => {
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      const title = senderName.startsWith('Global:') ? senderName : `New DM from @${senderName}`;
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification(title, {
            body: messageText,
            icon: '/logo.png',
            vibrate: [200, 100, 200]
          });
        } catch(e) {
          new Notification(title, { body: messageText, icon: '/logo.png' });
        }
      } else {
        new Notification(title, { body: messageText, icon: '/logo.png' });
      }
    }
  };

  // Privacy Blur Toggle
  if (privacyBlurBtn) {
    privacyBlurBtn.addEventListener('click', () => {
      isPrivacyBlurActive = !isPrivacyBlurActive;
      if (isPrivacyBlurActive) {
        privacyBlurBtn.classList.add('active');
        privacyBlurBtn.querySelector('.control-text').textContent = 'Blur On';
      } else {
        privacyBlurBtn.classList.remove('active');
        privacyBlurBtn.querySelector('.control-text').textContent = 'Blur Off';
      }
    });
  }

  // Theme Switcher (with Flowing Theme Wipe & Blurred Icon Crossfade)
  const updateThemeUI = (animateIcon = false) => {
    document.documentElement.setAttribute('data-theme', currentTheme);
    localStorage.setItem('schat_theme', currentTheme);
    const iconSvg = currentTheme === 'dark' 
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>';
    const label = currentTheme === 'dark' ? 'Dark' : 'Light';
    const setIcon = (el) => {
      if (!el) return;
      if (animateIcon && window.MotionFX) MotionFX.swapIcon(el, iconSvg);
      else el.innerHTML = iconSvg;
    };
    setIcon(themeModeBtn);
    setIcon(headerThemeBtn);
    setIcon(dropdownThemeIcon);
    setIcon(document.getElementById('desktopThemeBtn'));
    if (dropdownThemeValue) dropdownThemeValue.textContent = label;
    const settingsThemeLabel = document.getElementById('settingsThemeLabel');
    if (settingsThemeLabel) {
      settingsThemeLabel.textContent = currentTheme === 'light' ? 'Light Mode' : 'Dark Mode';
    }
  };

  const toggleTheme = (e) => {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    const canWipe = typeof document.startViewTransition === 'function'
      && (!window.MotionFX || !MotionFX.prefersReduced())
      && e && (typeof e.clientX === 'number' || e.currentTarget);

    if (!canWipe) {
      currentTheme = nextTheme;
      updateThemeUI(true);
      return;
    }

    let x = e.clientX;
    let y = e.clientY;
    if ((!x && !y) && e.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }

    // Unfold a short brush stroke at the pointer before sweeping the screen.
    // The tangent runs down-right. Only the destination theme sets the normal.
    const w = window.innerWidth, h = window.innerHeight;
    const direction = nextTheme === 'dark' ? 1 : -1;
    // In normalized diagonal coordinates the viewport spans [0,1] along
    // the stroke and [-0.5,0.5] across it, regardless of aspect ratio.
    const u = (x / w + y / h) / 2;
    const v = (y / h - x / w) / 2;
    const phase = Math.random() * Math.PI * 2;
    const wave = ([offset, spread, lead, trail, curl]) => {
      const front = [], back = [];
      const point = (along, across) =>
        `${x + w * (along - across)}px ${y + h * (along + across)}px`;
      for (let i = -32; i <= 32; i++) {
        const t = i / 32;
        const along = t * spread * (t < 0 ? u + 0.2 : 1.2 - u);
        const bend = curl * (0.055 * Math.sin(7 * along + phase + offset)
          + 0.024 * Math.sin(13 * along - phase));
        const taper = 1 - (1 - spread) * t ** 6;
        front.push(point(along, taper * ((direction * 0.62 - v) * lead + bend)));
        back.push(point(along, taper * ((-direction * 0.62 - v) * trail + bend)));
      }
      return { offset, clipPath: 'polygon(' + front.concat(back.reverse()).join(', ') + ')' };
    };

    document.documentElement.dataset.themeWipe = nextTheme;
    const transition = document.startViewTransition(() => {
      currentTheme = nextTheme;
      updateThemeUI(false);
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          [
            // time, lateral spread, leading edge, trailing fill, curvature
            [0,    0,    0,    0,    0],
            [0.16, 0.05, 0.045, 0.012, 0.015],
            [0.42, 1,    0.27, 1,    0.95],
            [0.70, 1,    0.68, 1,    1],
            [1,    1,    1,    1,    0]
          ].map(wave),
          {
            duration: 550,
            easing: 'cubic-bezier(0.32, 0.12, 0.28, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      })
      .catch(() => {})
      .finally(() => {
        transition.finished.finally(() => {
          delete document.documentElement.dataset.themeWipe;
        });
      });
  };

  updateThemeUI(false);
  if (themeModeBtn) themeModeBtn.addEventListener('click', (e) => toggleTheme(e));
  if (headerThemeBtn) headerThemeBtn.addEventListener('click', (e) => toggleTheme(e));
  if (dropdownThemeBtn) dropdownThemeBtn.addEventListener('click', (e) => {
    toggleTheme(e);
    closeOptionsDropdown();
  });

  // Sidebar elimination compatibility wrappers
  const openSidebar = () => {
    if (typeof showAppView === 'function') {
      showAppView('chats');
    }
  };

  const closeSidebar = () => {};

  if (mobileSidebarToggle) mobileSidebarToggle.addEventListener('click', openSidebar);
  if (closeSidebarBtn) closeSidebarBtn.addEventListener('click', closeSidebar);
  if (sidebarOverlay) sidebarOverlay.addEventListener('click', closeSidebar);

  // Web Audio Synthesizer
  const playSound = (type) => {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'send') {
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
      } else if (type === 'receive') {
        osc.frequency.setValueAtTime(600, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'delete') {
        osc.frequency.setValueAtTime(300, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } else if (type === 'tap') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(540, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.05);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
        osc.start();
        osc.stop(ctx.currentTime + 0.05);
      }
    } catch (e) {}
  };

  window.togglePasswordVisibility = (inputId, btn) => {
    const input = document.getElementById(inputId);
    if (!input) return;
    const isNowVisible = input.type === 'password';
    input.type = isNowVisible ? 'text' : 'password';
    if (isNowVisible) {
      btn.innerHTML = `<svg class="pwd-eye-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
      btn.setAttribute('aria-label', 'Hide password');
    } else {
      btn.innerHTML = `<svg class="pwd-eye-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
      btn.setAttribute('aria-label', 'Show password');
    }
  };



  const swapAuthForms = async (fromForm, toForm) => {
    hideElement(authAlert);
    if (!MotionFX.reduced) {
      await MotionFX.exit(fromForm, { y: -10 });
    }
    fromForm.classList.remove('active');
    fromForm.classList.add('hidden');
    fromForm.style.opacity = '';
    fromForm.style.filter = '';
    fromForm.style.transform = '';
    toForm.classList.remove('hidden');
    toForm.classList.add('active');
    await MotionFX.enter(toForm, { y: 16, bounce: 0.10 });
    MotionFX.staggerIn(toForm.querySelectorAll('.input-group, .avatar-selector, .btn-primary, .auth-switch'), { y: 10, step: 0.04 });
  };

  switchToRegisterBtn.addEventListener('click', () => {
    swapAuthForms(loginForm, registerForm);
  });

  switchToLoginBtn.addEventListener('click', () => {
    swapAuthForms(registerForm, loginForm);
  });

  if (avatarPicker) {
    avatarPicker.addEventListener('click', (e) => {
      const opt = e.target.closest('.avatar-opt');
      if (!opt) return;
      avatarPicker.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('selected'));
      opt.classList.add('selected');
      selectedAvatar = opt.dataset.avatar;
      MotionFX.press(opt);
    });
  }

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      soundToggleBtn.innerHTML = soundEnabled 
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';
    });
  }

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('regUsername').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;

    const btn = document.getElementById('registerBtn');
    const origRegText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Creating account...';
    }

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password, avatar: selectedAvatar })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');

      authToken = data.token;
      currentUser = data.user;
      localStorage.setItem('schat_token', authToken);
      localStorage.setItem('schat_user', JSON.stringify(currentUser));

      showAlert('Account created successfully!', 'success');
      setTimeout(initializeChatSession, 600);
    } catch (err) {
      showAlert(err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origRegText;
      }
    }
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;

    const btn = document.getElementById('loginBtn');
    const origLoginText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Signing in...';
    }

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');

      authToken = data.token;
      currentUser = data.user;
      localStorage.setItem('schat_token', authToken);
      localStorage.setItem('schat_user', JSON.stringify(currentUser));

      initializeChatSession();
    } catch (err) {
      showAlert(err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origLoginText;
      }
    }
  });

  const performLogout = async () => {
    if (!authToken) return;
    const headers = { Authorization: 'Bearer ' + authToken };
    authToken = null;
    clearDrafts();
    currentUser = null;
    sessionGeneration++;
    historyVersion++;
    for (const id of pendingSends.keys()) confirmSend(id);
    clearTimeout(wsReconnectTimer);
    clearInterval(pingInterval);
    ws?.close();
    localStorage.removeItem('schat_token');
    localStorage.removeItem('schat_user');
    chatView.classList.add('hidden');
    const getSubscription = async () => {
      const reg = await navigator.serviceWorker?.getRegistration();
      return reg?.pushManager?.getSubscription();
    };
    const sub = await Promise.race([
      getSubscription().catch(() => null),
      new Promise(resolve => setTimeout(() => resolve(null), 800))
    ]);
    const revoke = fetch('/api/logout', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub?.endpoint }),
      keepalive: true, signal: AbortSignal.timeout(5000)
    }).then(res => res.ok || res.status === 401).catch(() => false);
    sub?.unsubscribe().catch(() => {});
    if (!await revoke) sessionStorage.setItem('logoutWarning', '1');
    location.reload();
  };

  logoutBtn.addEventListener('click', performLogout);

  // Channel & DM Tab Switching
  globalChannelBtn.addEventListener('click', () => {
    closeSidebar();
    switchChatTab(null);
  });

  // Channel Context Menu Management
  const channelContextMenu = document.getElementById('channelContextMenu');
  const channelContextMenuOverlay = document.getElementById('channelContextMenuOverlay');
  const channelContextMenuCard = document.getElementById('channelContextMenuCard');
  const ctxCloseChatBtn = document.getElementById('ctxCloseChatBtn');

  const closeChannelContextMenu = () => {
    if (channelContextMenu) {
      channelContextMenu.style.display = 'none';
      channelContextMenu.classList.add('hidden');
    }
  };

  if (channelContextMenuOverlay) {
    channelContextMenuOverlay.addEventListener('click', closeChannelContextMenu);
  }

  let channelContextMenuTarget = null;

  if (ctxCloseChatBtn) {
    ctxCloseChatBtn.addEventListener('click', () => {
      closeChannelContextMenu();
      
      let isActive = false;
      if (channelContextMenuTarget === 'global' && !activeRecipient && activeRecipient !== 'empty') isActive = true;
      else if (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id && activeRecipient.id.toString() === channelContextMenuTarget) isActive = true;
      
      if (isActive) {
        switchChatTab('empty');
      } else {
        if (channelContextMenuTarget === 'global') {
          switchChatTab(null);
        } else {
          // Fetch the user from the sidebar list (actually allRegisteredUsers is empty initially, so just create an object from DOM or fetch it)
          // Wait, switchChatTab takes a user object: {id, username, avatar}
          // The best way to get it is finding it in allRegisteredUsers, but wait, allRegisteredUsers might not have them?
          // The DOM has the info! Or we can use the existing `switchChatTab` click logic!
          const targetEl = document.querySelector(`.online-user-item[data-user-id="${channelContextMenuTarget}"]`);
          if (targetEl) targetEl.click();
        }
      }
    });
  }

  const ctxTogglePushBtn = document.getElementById('ctxTogglePushBtn');
  if (ctxTogglePushBtn) {
    ctxTogglePushBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!channelContextMenuTarget) return;
      const targetId = channelContextMenuTarget;
      const isMuted = !myMutedChats.includes(targetId);
      
      const ctxTogglePushSwitch = document.getElementById('ctxTogglePushSwitch');
      const ctxTogglePushIcon = document.getElementById('ctxTogglePushIcon');
      
      // Optimistic update with blurred icon crossfade
      if (isMuted) {
        if (ctxTogglePushSwitch) ctxTogglePushSwitch.classList.remove('active');
        if (ctxTogglePushIcon) MotionFX.swapIcon(ctxTogglePushIcon, '🔕', { isText: true });
      } else {
        if (ctxTogglePushSwitch) ctxTogglePushSwitch.classList.add('active');
        if (ctxTogglePushIcon) MotionFX.swapIcon(ctxTogglePushIcon, '🔔', { isText: true });
      }
      
      setTimeout(() => {
        closeChannelContextMenu();
      }, 250);
      
      try {
        const res = await fetch('/api/users/mute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ targetId: targetId, isMuted })
        });
        if (res.ok) {
          const data = await res.json();
          myMutedChats = data.muted_chats;
        }
      } catch (err) {
        showAlert('Failed to update mute settings', 'error');
      }
    });
  }

  const handleChannelContextMenu = (e) => {
    e.preventDefault();
    
    // Determine the target ID based on the clicked element
    let targetId = 'global';
    let currentEl = e.currentTarget || (e.target && e.target.closest('[data-user-id]'));
    if (currentEl && currentEl.dataset && currentEl.dataset.userId) {
      targetId = currentEl.dataset.userId;
    }
    channelContextMenuTarget = targetId;
    
    if (channelContextMenu && channelContextMenuCard) {
      // Show menu
      channelContextMenu.style.display = '';
      channelContextMenu.classList.remove('hidden');

      const actualWidth = channelContextMenuCard.offsetWidth || 200;
      const actualHeight = channelContextMenuCard.offsetHeight || 100;
      
      let clientX = e.clientX;
      let clientY = e.clientY;

      if (e.touches && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      }

      let posX = clientX - 20;
      let posY = clientY - 20;

      if (posX + actualWidth > window.innerWidth - 12) posX = window.innerWidth - actualWidth - 12;
      if (posY + actualHeight > window.innerHeight - 12) posY = window.innerHeight - actualHeight - 12;
      if (posX < 12) posX = 12;
      if (posY < 12) posY = 12;

      channelContextMenuCard.style.left = `${posX}px`;
      channelContextMenuCard.style.top = `${posY}px`;

      MotionFX.popIn(channelContextMenuCard);
      
      // Update label for Close/Open Chat
      const ctxCloseChatLabel = ctxCloseChatBtn.querySelector('.context-label');
      let isActive = false;
      if (channelContextMenuTarget === 'global' && !activeRecipient && activeRecipient !== 'empty') isActive = true;
      else if (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id && activeRecipient.id.toString() === channelContextMenuTarget) isActive = true;
      
      if (isActive) {
        ctxCloseChatLabel.textContent = 'Close Chat';
      } else {
        ctxCloseChatLabel.textContent = 'Open Chat';
      }

      const ctxTogglePushBtn = document.getElementById('ctxTogglePushBtn');
      const ctxTogglePushSwitch = document.getElementById('ctxTogglePushSwitch');
      const ctxTogglePushIcon = document.getElementById('ctxTogglePushIcon');
      
      if (window.matchMedia('(display-mode: standalone)').matches) {
        if (ctxTogglePushBtn) ctxTogglePushBtn.style.display = 'flex';
        if (myMutedChats && myMutedChats.includes(targetId)) {
          if (ctxTogglePushIcon) ctxTogglePushIcon.textContent = '🔕';
          if (ctxTogglePushSwitch) ctxTogglePushSwitch.classList.remove('active');
        } else {
          if (ctxTogglePushIcon) ctxTogglePushIcon.textContent = '🔔';
          if (ctxTogglePushSwitch) ctxTogglePushSwitch.classList.add('active');
        }
      } else {
        if (ctxTogglePushBtn) ctxTogglePushBtn.style.display = 'none';
      }
    }
  };

  globalChannelBtn.addEventListener('contextmenu', handleChannelContextMenu);
  let channelLongPressTimer = null;
  globalChannelBtn.addEventListener('touchstart', (e) => {
    channelLongPressTimer = setTimeout(() => handleChannelContextMenu(e), 500);
  }, { passive: true });
  globalChannelBtn.addEventListener('touchend', () => clearTimeout(channelLongPressTimer));
  globalChannelBtn.addEventListener('touchmove', () => clearTimeout(channelLongPressTimer));

  
  // ================= MODERN BOTTOM PILL NAVIGATION & HOME HUB =================
  const bottomPillNav = document.getElementById('bottomPillNav');
  const pillNavIndicator = document.getElementById('pillNavIndicator');
  const pillNavHub = document.getElementById('pillNavHub');
  const pillNavGlobal = document.getElementById('pillNavGlobal');
  const pillNavMessages = document.getElementById('pillNavMessages');
  const pillNavRequests = document.getElementById('pillNavRequests');
  const pillNavSettings = document.getElementById('pillNavSettings');

  const updatePillIndicator = (activeBtn, animated = true) => {
    if (!pillNavIndicator || !activeBtn || !bottomPillNav) return;
    const navRect = bottomPillNav.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    if (navRect.width === 0 || btnRect.width === 0) return;

    const leftOffset = btnRect.left - navRect.left;
    const width = btnRect.width;

    if (!animated) {
      pillNavIndicator.style.transition = 'none';
    } else {
      pillNavIndicator.style.transition = 'transform 0.38s cubic-bezier(0.16, 1, 0.3, 1), width 0.32s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease';
    }
    pillNavIndicator.style.transform = `translate3d(${leftOffset}px, 0, 0)`;
    pillNavIndicator.style.width = `${width}px`;
    pillNavIndicator.style.opacity = '1';
  };

  const setActivePillTab = (tabName, animated = true) => {
    if (!bottomPillNav) return;
    const items = bottomPillNav.querySelectorAll('.pill-nav-item');
    items.forEach(item => {
      item.classList.remove('active');
      item.removeAttribute('aria-current');
    });

    let targetBtn = pillNavHub;
    if (tabName === 'global') targetBtn = pillNavGlobal;
    else if (tabName === 'messages') targetBtn = pillNavMessages;
    else if (tabName === 'requests') targetBtn = pillNavRequests;
    else if (tabName === 'settings') targetBtn = pillNavSettings;

    if (targetBtn) {
      targetBtn.classList.add('active');
      targetBtn.setAttribute('aria-current', 'page');
      requestAnimationFrame(() => updatePillIndicator(targetBtn, animated));
    }
  };

  window.addEventListener('resize', () => {
    const activeBtn = bottomPillNav ? bottomPillNav.querySelector('.pill-nav-item.active') : null;
    if (activeBtn) updatePillIndicator(activeBtn, false);
  });

  let lastRenderedAppView = 'hub';
  const showAppView = (viewName, data = null) => {
    if (viewName === 'hub' && window.innerWidth < 860) viewName = 'chats';
    const views = {
      hub: document.getElementById('viewHub'),
      chats: document.getElementById('viewChats'),
      chat: document.getElementById('viewChat'),
      requests: document.getElementById('viewRequests'),
      settings: document.getElementById('viewSettings')
    };

    const applyAppView = () => {
      // Close floating overlays
      const overlayModals = [
        document.getElementById('aboutModal'),
        document.getElementById('adminModal'),
        document.getElementById('langModal'),
        document.getElementById('avatarCropperModal')
      ];
      overlayModals.forEach(m => { if (m) hideElement(m); });

      // Hide all top-level views (preserve active right-hand chat pane on desktop split when targeting 'chats')
      const isDesktopSplit = window.innerWidth >= 860;
      const preserveRightPane = isDesktopSplit && viewName === 'chats';
      Object.values(views).forEach(v => {
        if (!v) return;
        if (preserveRightPane && v.id === 'viewChat') return;
        v.classList.remove('active');
      });

      const desktopGlobalRow = document.getElementById('desktopGlobalChannelRow');
      if (desktopGlobalRow) {
        desktopGlobalRow.classList.toggle('active', viewName === 'global');
      }

      const adminView = document.getElementById('adminCommandView');
      if (adminView && viewName !== 'admin') {
        adminView.classList.remove('active');
        adminView.classList.add('hidden');
      }

      if (viewName === 'admin') {
        showAdminCommandCenter();
        return;
      }

      if (viewName === 'hub') {
        if (views.hub) views.hub.classList.add('active');
        setActivePillTab('hub');
        if (typeof renderHomeHubQuickContacts === 'function') renderHomeHubQuickContacts();
        const welcomeGreeting = document.getElementById('welcomeGreeting');
        if (welcomeGreeting && typeof currentUser !== 'undefined' && currentUser) {
          const greeting = getTimeGreeting();
          welcomeGreeting.innerHTML = `${greeting}, <span style="opacity: 0.9; font-weight: 600;">${escapeHtml(currentUser.username)}</span>.`;
        }
        if (window.MotionFX && !MotionFX.prefersReduced()) {
          const hubTargets = document.querySelectorAll('#viewHub .hub-action-card, #homeHubQuickContactsRow .quick-contact-chip');
          if (hubTargets.length) MotionFX.staggerIn(Array.from(hubTargets).slice(0, 8), { y: 10, step: 0.025 });
        }
      } else if (viewName === 'global') {
        if (views.chat) views.chat.classList.add('active');
        setActivePillTab('global');
        const backBtn = document.getElementById('backToChatsBtn');
        if (backBtn) backBtn.style.display = 'none';
        switchChatTab(null);
      } else if (viewName === 'chats') {
        if (views.chats) views.chats.classList.add('active');
        setActivePillTab('messages');
        if (typeof updateOnlineUsers === 'function') updateOnlineUsers();
        if (window.innerWidth >= 860) {
          const anyRightVisible = [views.chat, views.requests, views.settings, views.hub].some(v => v && v.classList.contains('active'));
          if (!anyRightVisible && views.chat) {
            views.chat.classList.add('active');
            switchChatTab(null);
          }
          const searchInp = document.getElementById('filterInput');
          if (searchInp) searchInp.focus();
        } else if (window.MotionFX && !MotionFX.prefersReduced()) {
          const chatRows = document.querySelectorAll('#viewChats .online-user-item');
          if (chatRows.length) MotionFX.staggerIn(Array.from(chatRows).slice(0, 10), { y: 8, step: 0.02 });
        }
      } else if (viewName === 'dm') {
        if (views.chat) views.chat.classList.add('active');
        setActivePillTab('messages');
        const backBtn = document.getElementById('backToChatsBtn');
        if (backBtn) backBtn.style.display = 'inline-flex';
        if (data) switchChatTab(data);
      } else if (viewName === 'requests') {
        if (views.requests) views.requests.classList.add('active');
        setActivePillTab('requests');
        if (typeof renderPendingRequests === 'function') renderPendingRequests();
      } else if (viewName === 'settings') {
        if (views.settings) views.settings.classList.add('active');
        setActivePillTab('settings');
        if (typeof populateSettingsView === 'function') populateSettingsView();
      }
      lastRenderedAppView = viewName;
    };

    const canViewTransition = typeof document.startViewTransition === 'function'
      && (!window.MotionFX || !MotionFX.prefersReduced())
      && viewName !== 'admin'
      && lastRenderedAppView !== viewName
      && !document.documentElement.dataset.themeWipe;

    if (canViewTransition) {
      try {
        document.startViewTransition(() => applyAppView());
        return;
      } catch (_) {}
    }
    applyAppView();
  };
  window.showAppView = showAppView;

  if (pillNavHub) {
    pillNavHub.addEventListener('click', () => {
      playSound('tap');
      showAppView('hub');
    });
  }

  if (pillNavGlobal) {
    pillNavGlobal.addEventListener('click', () => {
      playSound('tap');
      showAppView('global');
    });
  }

  if (pillNavMessages) {
    pillNavMessages.addEventListener('click', () => {
      playSound('tap');
      showAppView('chats');
    });
  }

  if (pillNavRequests) {
    pillNavRequests.addEventListener('click', () => {
      playSound('tap');
      showAppView('requests');
    });
  }

  if (pillNavSettings) {
    pillNavSettings.addEventListener('click', () => {
      playSound('tap');
      showAppView('settings');
    });
  }

  const desktopGlobalChannelRow = document.getElementById('desktopGlobalChannelRow');
  if (desktopGlobalChannelRow) {
    desktopGlobalChannelRow.addEventListener('click', () => {
      playSound('tap');
      showAppView('global');
    });
  }

  const desktopRequestsBtn = document.getElementById('desktopRequestsBtn');
  if (desktopRequestsBtn) {
    desktopRequestsBtn.addEventListener('click', () => {
      playSound('tap');
      showAppView('requests');
    });
  }

  const desktopSettingsBtn = document.getElementById('desktopSettingsBtn');
  if (desktopSettingsBtn) {
    desktopSettingsBtn.addEventListener('click', () => {
      playSound('tap');
      showAppView('settings');
    });
  }

  const desktopThemeBtn = document.getElementById('desktopThemeBtn');
  if (desktopThemeBtn) {
    desktopThemeBtn.addEventListener('click', (e) => toggleTheme(e));
  }

  // Action cards on Home Hub
  const hubStartChatBtn = document.getElementById('hubStartChatBtn');
  if (hubStartChatBtn) {
    hubStartChatBtn.addEventListener('click', () => {
      playSound('tap');
      showAppView('chats');
    });
  }
  const hubOpenGlobalBtn = document.getElementById('hubOpenGlobalBtn');
  if (hubOpenGlobalBtn) {
    hubOpenGlobalBtn.addEventListener('click', () => {
      playSound('tap');
      showAppView('global');
    });
  }

  // Header navigation buttons
  const backToChatsBtn = document.getElementById('backToChatsBtn');
  if (backToChatsBtn) {
    backToChatsBtn.addEventListener('click', () => {
      playSound('tap');
      showAppView('chats');
    });
  }

  // Settings screen quick option handlers
  const settingsThemeToggle = document.getElementById('settingsThemeToggle');
  if (settingsThemeToggle) {
    settingsThemeToggle.addEventListener('click', (e) => {
      toggleTheme(e);
    });
  }
  const settingsSoundToggle = document.getElementById('settingsSoundToggle');
  if (settingsSoundToggle) {
    settingsSoundToggle.addEventListener('click', () => {
      toggleSound();
      const settingsSoundLabel = document.getElementById('settingsSoundLabel');
      if (settingsSoundLabel) {
        settingsSoundLabel.textContent = soundEnabled ? 'Enabled' : 'Muted';
      }
    });
  }
  const settingsLangBtn = document.getElementById('settingsLangBtn');
  if (settingsLangBtn) {
    settingsLangBtn.addEventListener('click', () => {
      openLangModal();
    });
  }
  const settingsAboutBtn = document.getElementById('settingsAboutBtn');
  if (settingsAboutBtn) {
    settingsAboutBtn.addEventListener('click', () => {
      openAboutModal();
    });
  }
  const settingsLogoutBtn = document.getElementById('settingsLogoutBtn');
  if (settingsLogoutBtn) {
    settingsLogoutBtn.addEventListener('click', performLogout);
  }

  // Home Hub Quick Contacts Launcher
  const renderHomeHubQuickContacts = () => {
    const quickSection = document.getElementById('homeHubQuickContactsSection');
    const quickRow = document.getElementById('homeHubQuickContactsRow');
    if (!quickSection || !quickRow) return;

    const seen = new Set();
    const uniqueContacts = (acceptedContacts || []).filter(c => {
      if (seen.has(Number(c.id))) return false;
      seen.add(Number(c.id));
      return true;
    });
    const contactsToShow = uniqueContacts.slice(0, 6);

    if (contactsToShow.length === 0) {
      quickSection.style.display = 'none';
      return;
    }

    quickRow.innerHTML = contactsToShow.map(c => `
      <div class="quick-contact-chip" data-user-id="${c.id}" data-username="${c.username}" data-avatar="${c.avatar || '⚡'}">
        <span class="chip-avatar">${renderAvatarHTML(c.avatar, c.username, 'mini')}</span>
        <span class="chip-name">@${c.username}</span>
      </div>
    `).join('');

    quickRow.querySelectorAll('.quick-contact-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const id = parseInt(chip.getAttribute('data-user-id'), 10);
        const username = chip.getAttribute('data-username');
        const avatar = chip.getAttribute('data-avatar');
        playSound('tap');
        if (typeof showAppView === 'function') {
          showAppView('dm', { id, username, avatar });
        } else {
          switchChatTab({ id, username, avatar });
        }
      });
    });

    quickSection.style.display = 'block';
  };

  // Keyboard tucking for mobile input (syncs with < 860px bottom nav visibility)
  if (messageInput && bottomPillNav) {
    messageInput.addEventListener('focus', () => {
      if (window.innerWidth < 860) {
        bottomPillNav.classList.add('keyboard-tucked');
        const chatFooter = document.querySelector('.chat-footer');
        if (chatFooter) chatFooter.style.setProperty('padding-bottom', '10px', 'important');
      }
    });
    messageInput.addEventListener('blur', () => {
      bottomPillNav.classList.remove('keyboard-tucked');
      const chatFooter = document.querySelector('.chat-footer');
      if (chatFooter) chatFooter.style.paddingBottom = '';
      const activeBtn = bottomPillNav.querySelector('.pill-nav-item.active');
      if (activeBtn) updatePillIndicator(activeBtn, false);
    });
  }
  
  function getTimeGreeting() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    if (hour >= 17 && hour < 22) return 'Good evening';
    return 'Welcome back';
  }

  // Drafts live on this device only and are cleared on sign-out.
  const draftPrefix = () => 'schat_draft:' + currentUser.id + ':';
  const draftKey = () => draftPrefix() + (activeRecipient?.id || 'global');
  const saveDraft = () => {
    if (!currentUser || activeRecipient === 'empty') return;
    try {
      if (messageInput.value) localStorage.setItem(draftKey(), messageInput.value);
      else localStorage.removeItem(draftKey());
    } catch { /* Storage restrictions must not prevent sending. */ }
  };
  const clearDrafts = () => {
    if (!currentUser) return;
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(draftPrefix())) localStorage.removeItem(key);
      }
    } catch { /* Storage may be unavailable. */ }
  };
  const fitComposer = () => {
    messageInput.style.height = 'auto';
    messageInput.style.height = messageInput.scrollHeight + 'px';
  };
  messageInput.addEventListener('input', fitComposer);
  window.addEventListener('resize', fitComposer);
  messageInput.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || event.shiftKey) return;
    if (window.matchMedia('(pointer: coarse)').matches && !event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    messageForm.requestSubmit();
  });
  messageInput.addEventListener('input', saveDraft);

  const switchChatTab = (recipient) => {
    activeRecipient = recipient;
    messageInput.value = '';
    if (currentUser && recipient !== 'empty') {
      try { messageInput.value = localStorage.getItem(draftKey()) || ''; } catch {}
    }
    jumpLatest.hidden = true;
    requestAnimationFrame(fitComposer);
    setReplyState(null);
    hideElement(typingBanner);
    closeSidebar();

    document.querySelectorAll('.online-user-item').forEach(el => el.classList.remove('active'));
    globalChannelBtn.classList.remove('active');

    const chatWrapper = document.querySelector('.chat-wrapper');

    const closeChatBtn = document.getElementById('closeChatBtn');
    if (closeChatBtn) closeChatBtn.style.display = activeRecipient === 'empty' ? 'none' : '';

    if (activeRecipient === 'empty') {
      if (typeof showAppView === 'function') {
        showAppView('hub');
        return;
      }
      chatWrapper.classList.add('empty-state');
      const welcomeGreeting = document.getElementById('welcomeGreeting');
      if (welcomeGreeting && typeof currentUser !== 'undefined' && currentUser) {
        const greeting = getTimeGreeting();
        welcomeGreeting.innerHTML = `${greeting}, <span style="opacity: 0.9; font-weight: 600;">${currentUser.username}</span>.`;
      }
      setActivePillTab('hub');
      renderHomeHubQuickContacts();
      return;
    }

    chatWrapper.classList.remove('empty-state');
    const chatFooter = document.querySelector('.chat-footer');
    if (chatFooter) chatFooter.style.display = '';

    const attachBtnGlobal = document.getElementById('attachBtn');
    const micBtnGlobal = document.getElementById('micBtn');

    if (!activeRecipient) {
      if (attachBtnGlobal) attachBtnGlobal.style.display = 'none';
      if (micBtnGlobal) micBtnGlobal.style.display = 'none';
      if (headerRemoveContactBtn) headerRemoveContactBtn.style.display = 'none';
      globalChannelBtn.classList.add('active');
      setActivePillTab('global');
      roomAvatar.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>';
      roomTitle.textContent = 'Global Channel';
      roomSubtitle.innerHTML = '<span class="pulse-dot"></span> Public Channel';
// Global welcome header rendered by loadMessageHistory
    } else {
      if (attachBtnGlobal) attachBtnGlobal.style.display = 'flex';
      if (micBtnGlobal) micBtnGlobal.style.display = 'flex';
      if (headerRemoveContactBtn) headerRemoveContactBtn.style.display = 'flex';
      setActivePillTab('messages');
      if (unreadCounts[activeRecipient.id]) {
        unreadCounts[activeRecipient.id] = 0;
      }
      updateUnreadBadgesUI();

      const userEl = document.querySelector(`.online-user-item[data-user-id="${activeRecipient.id}"]`);
      if (userEl) userEl.classList.add('active');

      roomAvatar.innerHTML = renderAvatarHTML(activeRecipient.avatar, activeRecipient.username, 'no-hover');
      roomAvatar.onclick = () => window.openAvatarLightbox(activeRecipient);
      roomAvatar.style.cursor = 'pointer';
      roomTitle.textContent = `@${activeRecipient.username}`;
      roomSubtitle.innerHTML = '<span class="pulse-dot"></span> Direct Message';
// DM welcome header rendered by loadMessageHistory

    }

    closeSidebar();
    loadMessageHistory();
  };

  const updateBadgeCountWithOdometer = (el, nextText, isVisible) => {
    if (!el) return;
    if (!isVisible) {
      el.style.display = 'none';
      el.textContent = nextText;
      return;
    }
    const wasHidden = el.style.display === 'none' || !el.style.display;
    el.style.display = 'inline-block';
    if (!wasHidden && window.MotionFX && typeof MotionFX.tickNumber === 'function') {
      MotionFX.tickNumber(el, nextText);
    } else {
      el.textContent = nextText;
    }
  };

  const updateUnreadBadgesUI = () => {
    totalUnreadDM = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

    if (totalUnreadDM > 0) {
      document.title = `(${totalUnreadDM}) New DM — SChat™`;
    } else {
      document.title = 'SChat™ — Real-Time Messaging Platform';
    }

    const pillUnreadBadge = document.getElementById('pillUnreadBadge');
    const nextUnreadText = totalUnreadDM > 99 ? '99+' : String(totalUnreadDM);
    updateBadgeCountWithOdometer(pillUnreadBadge, nextUnreadText, totalUnreadDM > 0);

    const bentoUnreadCounter = document.getElementById('bentoUnreadCounter');
    if (bentoUnreadCounter) {
      const nextBentoText = totalUnreadDM > 0 ? `${totalUnreadDM} Unread` : '0 Unread';
      if (window.MotionFX && bentoUnreadCounter.textContent !== nextBentoText) {
        MotionFX.tickNumber(bentoUnreadCounter, nextBentoText);
      } else {
        bentoUnreadCounter.textContent = nextBentoText;
      }
    }

    for (const [userId, count] of Object.entries(unreadCounts)) {
      const userItem = document.querySelector(`.online-user-item[data-user-id="${userId}"]`);
      if (userItem) {
        let badgeEl = userItem.querySelector('.unread-badge');
        if (count > 0) {
          if (!badgeEl) {
            badgeEl = document.createElement('span');
            badgeEl.className = 'unread-badge';
            badgeEl.textContent = String(count);
            userItem.appendChild(badgeEl);
          } else if (window.MotionFX) {
            MotionFX.tickNumber(badgeEl, String(count));
          } else {
            badgeEl.textContent = String(count);
          }
        } else if (badgeEl) {
          badgeEl.remove();
        }
      }
    }
  };

  const updateRequestsBadgeUI = () => {
    const incomingCount = incomingContactRequests ? incomingContactRequests.length : 0;
    const pillRequestsBadge = document.getElementById('pillRequestsBadge');
    const nextReqText = incomingCount > 99 ? '99+' : String(incomingCount);
    updateBadgeCountWithOdometer(pillRequestsBadge, nextReqText, incomingCount > 0);

    const sidebarRequestsBadgeEl = document.getElementById('sidebarRequestsBadge');
    updateBadgeCountWithOdometer(sidebarRequestsBadgeEl, String(incomingCount), incomingCount > 0);
    const desktopRequestsBadgeEl = document.getElementById('desktopRequestsBadge');
    updateBadgeCountWithOdometer(desktopRequestsBadgeEl, nextReqText, incomingCount > 0);
  };

  const initializeChatSession = async () => {
    if (!authToken || !currentUser) return;

    if (currentUser.role === 'super_admin') {
      showAdminCommandCenter();
      connectWebSocket();
      return;
    }

    try {
      const muteRes = await fetch('/api/users/muted_chats', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (muteRes.ok) {
        const data = await muteRes.json();
        myMutedChats = data.muted_chats || [];
      }
    } catch(err) {}

    try {
      myAvatarEl.innerHTML = renderAvatarHTML(currentUser.avatar, currentUser.username, 'no-hover');
      myAvatarEl.onclick = () => window.openAvatarLightbox(currentUser);
      const profileAvatarPreview = document.getElementById('profileAvatarPreview');
      const profileAvatarResetBtn = document.getElementById('profileAvatarResetBtn');
      if (profileAvatarPreview) {
        profileAvatarPreview.innerHTML = renderAvatarHTML(currentUser.avatar, currentUser.username, 'no-hover');
        if (profileAvatarResetBtn) {
          if (isImageAvatar(currentUser.avatar)) {
            profileAvatarResetBtn.classList.remove('hidden');
          } else {
            profileAvatarResetBtn.classList.add('hidden');
          }
        }
      }
      myUsernameEl.textContent = currentUser.username;
      if (myBioEl) myBioEl.textContent = currentUser.bio || 'Online';
    } catch(e) { console.error('Avatar init error:', e); }

    const adminBtn = document.getElementById('adminBtn');
    if (adminBtn) {
      if (currentUser && currentUser.role === 'super_admin') {
        adminBtn.classList.remove('hidden');
        adminBtn.style.display = 'inline-flex';
      } else {
        adminBtn.classList.add('hidden');
        adminBtn.style.display = 'none';
      }
    }

    

  
  const enterChat = () => {
    authView.classList.add('hidden');
    authView.style.opacity = '';
    authView.style.filter = '';
    authView.style.transform = '';
    chatView.classList.remove('hidden');

    if (typeof showAppView === 'function') {
      showAppView(window.innerWidth >= 860 ? 'global' : 'chats');
    }

    try {
      MotionFX.enter(chatView, { y: 12, bounce: 0.08 });
    } catch(e) {}
  };
    enterChat();

    requestNotificationPermission();
    await loadAllUsers();
    // switchChatTab already requests history when a conversation opens.
    connectWebSocket();
    subscribeToPushNotifications();
  };

  const loadAllUsers = async () => {
    try {
      const [usersRes, convRes] = await Promise.all([
        fetch('/api/users', { headers: { 'Authorization': `Bearer ${authToken}` } }),
        fetch('/api/conversations', { headers: { 'Authorization': `Bearer ${authToken}` } })
      ]);
      
      if (usersRes.ok) {
        const data = await usersRes.json();
        allRegisteredUsers = data.users || [];
      }
      
      if (convRes.ok) {
        const convData = await convRes.json();
        chattedUserIds = new Set(convData.conversationUserIds || []);
      }
      
      await fetchUserContacts();
      updateOnlineUsers();
    } catch (err) {
      console.error('Failed to load users/conversations:', err);
    }
  };

  const loadMessageHistory = async () => {
    const version = ++historyVersion;
    const recipient = activeRecipient;
    if (activeRecipient === 'empty') return;
    const incoming = new Map();
    liveDuringHistory = incoming;
    try {
      const url = activeRecipient 
        ? `/api/messages?recipient_id=${activeRecipient.id}` 
        : '/api/messages';

      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });

      if (version !== historyVersion || recipient !== activeRecipient) return;
      if (res.status === 401 || res.status === 403) {
        performLogout();
        showAlert('Session expired. Please sign in again.', 'error');
        return;
      }

      if (!res.ok) return;

      const renewedToken = res.headers.get('X-Renewed-Token');
      if (renewedToken) {
        authToken = renewedToken;
        localStorage.setItem('schat_token', authToken);
      }

      const data = await res.json();
      if (version !== historyVersion || recipient !== activeRecipient) return;
      const known = new Set(data.messages.map(m => m.id));
      for (const [id, message] of incoming) {
        if (!known.has(id)) data.messages.push(message);
      }
      const introIcon = activeRecipient
        ? '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>'
        : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>';

      jumpLatest.hidden = true;
      messagesFeed.innerHTML = `
        <div class="chat-intro-watermark">
          <div class="intro-icon-ring">${introIcon}</div>
          <h3 id="welcomeTitle" class="intro-title">${activeRecipient ? activeRecipient.username : 'Global Channel'}</h3>
          <p id="welcomeSubtitle" class="intro-subtitle">${activeRecipient ? 'Direct conversation.' : 'Public broadcast channel. Real-time across all devices.'}</p>
        </div>
      `;
      lastRenderedDate = null;

      if (data.messages && data.messages.length > 0) {
        data.messages.forEach(msg => {
          if (Number(msg.user_id) === Number(currentUser.id)) confirmSend(msg.client_temp_id);
          renderMessage(msg, { animateEnter: false });
        });
        scrollToBottom(true);

        // Verify if any message in loaded history is actively pinned
        const activePinned = data.messages.find(m => m.is_pinned === 1);
        if (activePinned && pinnedBanner) {
          if (pinnedTextSnippet) pinnedTextSnippet.textContent = activePinned.content;
          showElement(pinnedBanner);
        } else if (pinnedBanner) {
          if (pinnedTextSnippet) pinnedTextSnippet.textContent = '';
          hideElement(pinnedBanner);
        }
      } else if (pinnedBanner) {
        if (pinnedTextSnippet) pinnedTextSnippet.textContent = '';
        hideElement(pinnedBanner);
      }
      for (const entry of pendingSends.values()) renderPending(entry);
      scheduleReceipts();
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      if (liveDuringHistory === incoming) liveDuringHistory = null;
    }
  };


  // History and live messages share the same viewport check. A hidden chat
  // may acknowledge delivery but only visible incoming bubbles become read.
  let receiptFrame = 0;
  const scheduleReceipts = () => {
    if (receiptFrame) return;
    receiptFrame = requestAnimationFrame(() => {
      receiptFrame = 0;
      if (!currentUser || !activeRecipient?.id || !isWSAuthenticated || ws?.readyState !== WebSocket.OPEN) return;
      const focused = document.hasFocus() && !document.hidden && document.querySelector('#viewChat.active');
      const bounds = messagesFeed.getBoundingClientRect();
      const delivered = [], read = [];
      for (const card of messagesFeed.querySelectorAll('.message-card.incoming')) {
        const msg = card._msgData;
        if (!msg || msg.status === 'read' || Number(msg.recipient_id) !== Number(currentUser.id)
            || Number(msg.user_id) !== Number(activeRecipient.id)) continue;
        const rect = card.querySelector('.msg-bubble').getBoundingClientRect();
        const visible = Math.min(rect.bottom, bounds.bottom, innerHeight) - Math.max(rect.top, bounds.top, 0);
        if (focused && rect.height && visible >= Math.min(rect.height, bounds.height) / 2) {
          read.push(msg.id);
          msg.status = 'read';
        } else if (msg.status === 'sent') {
          delivered.push(msg.id);
          msg.status = 'delivered';
        }
      }
      for (const [type, ids] of [['client_ack_delivered', delivered], ['client_ack_read', read]]) {
        for (let i = 0; i < ids.length; i += 100) {
          ws.send(JSON.stringify({ type, message_ids: ids.slice(i, i + 100) }));
        }
      }
    });
  };
  messagesFeed.addEventListener('scroll', scheduleReceipts, { passive: true });
  window.addEventListener('focus', scheduleReceipts);
  window.addEventListener('resize', scheduleReceipts);
  document.addEventListener('visibilitychange', scheduleReceipts);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready.then(registration => {
          registration.update();
        }).catch(err => console.error('SW update check failed:', err));
      }
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'visibility', status: document.hidden ? 'background' : 'foreground' }));
    }
  });

  let wsReconnectTimer = null;
  let reconnecting = false;

  const connectWebSocket = () => {
    if (!authToken) return;
    
    // Single-instance connection guard: never recreate if already open or connecting
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;

    try {
      ws = new WebSocket(wsUrl);
    } catch(e) {
      console.error('WebSocket instantiation error:', e);
      return;
    }

    const socket = ws;
    ws.onopen = () => {
      if (socket !== ws || !authToken) return socket.close();
      console.log('⚡ Connected to SChat WebSocket Server');
      isWSAuthenticated = false;
      ws.send(JSON.stringify({ type: 'auth', token: authToken }));

      if (wsReconnectTimer) {
        clearTimeout(wsReconnectTimer);
        wsReconnectTimer = null;
      }

      if (pingInterval) clearInterval(pingInterval);
      pingInterval = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    ws.onmessage = (event) => {
      if (socket !== ws || !authToken) return;
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'auth_error') {
          performLogout();
          showAlert('Authentication failed. Please sign in again.', 'error');
          return;
        }

        if (data.type === 'auth_success') {
          isWSAuthenticated = true;
          if (data.token) {
            authToken = data.token;
            localStorage.setItem('schat_token', authToken);
          }
          if (currentUser && currentUser.role === 'super_admin') {
            const elActive = document.getElementById('adminStatActiveUsers');
            if (elActive && data.onlineUsers) elActive.textContent = data.onlineUsers.length;
          }
          updateOnlineUsers(data.onlineUsers);
          if (reconnecting && currentUser?.role !== 'super_admin') {
            reconnecting = false;
            loadMessageHistory().finally(flushOutboundQueue);
          } else flushOutboundQueue();

          scheduleReceipts();
        } else if (data.type === 'global_announcement') {
          if (currentUser && currentUser.role === 'super_admin') {
            return; // The sender already gets a "System broadcast sent!" toast in the send function.
          }
          
          const overlay = document.createElement('div');
          overlay.style.position = 'fixed';
          overlay.style.top = '0'; overlay.style.left = '0';
          overlay.style.width = '100vw'; overlay.style.height = '100vh';
          overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.8)';
          overlay.style.backdropFilter = 'blur(10px)';
          overlay.style.display = 'flex';
          overlay.style.alignItems = 'center';
          overlay.style.justifyContent = 'center';
          overlay.style.zIndex = '999999';
          
          const modal = document.createElement('div');
          modal.style.background = 'var(--panel-bg)';
          modal.style.padding = '40px';
          modal.style.borderRadius = '24px';
          modal.style.border = '1px solid var(--primary-accent)';
          modal.style.boxShadow = '0 20px 40px rgba(0, 0, 0, 0.5), 0 0 40px rgba(138, 43, 226, 0.2)';
          modal.style.maxWidth = '500px';
          modal.style.width = '90%';
          modal.style.textAlign = 'center';
          
          // Escape the message to prevent XSS
          const escapedMessage = data.message.replace(/</g, '&lt;').replace(/>/g, '&gt;');
          
          modal.innerHTML = `
            <div style="font-size: 3rem; margin-bottom: 20px;">📢</div>
            <h2 style="font-size: 1.5rem; font-weight: 800; color: var(--text-main); margin-bottom: 16px;">Admin Broadcast</h2>
            <p style="font-size: 1.1rem; color: var(--text-muted); line-height: 1.6; margin-bottom: 30px;">${escapedMessage}</p>
            <button class="btn btn-primary" style="width: 100%; border-radius: 12px; font-weight: 700;">Acknowledge</button>
          `;
          
          const btn = modal.querySelector('button');
          btn.onclick = () => {
            if (window.MotionFX) {
              window.MotionFX.exit(modal, { scale: 0.9 }).then(() => overlay.remove());
            } else {
              overlay.remove();
            }
          };
          
          overlay.appendChild(modal);
          document.body.appendChild(overlay);
          if (window.MotionFX) window.MotionFX.popIn(modal);
        } else if (data.type === 'new_message') {
          if (Number(data.user_id) === Number(currentUser.id)) confirmSend(data.client_temp_id);
          // Instantly ACK delivery if this message is for me (prevents Sender from needing refresh)
          if (data.recipient_id && Number(data.recipient_id) === Number(currentUser.id) && ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'client_ack_delivered', message_ids: [data.id || data.messageId] }));
            if (data.status === 'sent') data.status = 'delivered';
          }

          if (data.user_id && Number(data.user_id) !== Number(currentUser.id)) {
            if (!chattedUserIds.has(Number(data.user_id))) {
              chattedUserIds.add(Number(data.user_id));
              updateOnlineUsers();
            }
          }
          let isCurrentTab = false;

          if (!activeRecipient) {
            isCurrentTab = !data.recipient_id || data.recipient_id === 'null' || Number(data.recipient_id) === 0;
          } else {
            const msgSender = Number(data.user_id);
            const msgTarget = Number(data.recipient_id);
            const activeId = Number(activeRecipient.id);
            const myId = Number(currentUser.id);

            isCurrentTab = (msgSender === myId && msgTarget === activeId) || (msgSender === activeId && msgTarget === myId);
          }

          if (isCurrentTab && document.querySelector('#viewChat.active')) {
            liveDuringHistory?.set(data.id, data);
            let existingOptimistic = null;
            if (data.client_temp_id && Number(data.user_id) === Number(currentUser.id)) {
              existingOptimistic = document.querySelector(`.message-card[data-msg-id="${data.client_temp_id}"]`);
            }
            if (existingOptimistic) {
              existingOptimistic.querySelector('.send-failure')?.remove();
              existingOptimistic.querySelector('.msg-status-icon').hidden = false;
              existingOptimistic.dataset.msgId = data.id;
              existingOptimistic.classList.remove('msg-sending');
              existingOptimistic._msgData = data;
              setStatusIconElement(existingOptimistic.querySelector('.msg-status-icon'), data.status || 'sent');
              if (data.expires_at) {
                attachMessageExpiryTimer(existingOptimistic, data.id, data.expires_at);
              }
            } else {
              const follow = isNearLatest() || Number(data.user_id) === Number(currentUser.id);
              renderMessage(data);
              if (follow) scrollToBottom();
              else jumpLatest.hidden = false;
            }
            scheduleReceipts();
            if (autoTranslateEnabled && Number(data.user_id) !== Number(currentUser.id)) {
              setTimeout(() => {
                const newCard = document.querySelector(`.message-card[data-msg-id="${data.id || data.messageId}"]`);
                if (newCard) translateMessageCard(newCard, data.content, targetLanguage);
              }, 150);
            }

          } else if (data.recipient_id && Number(data.recipient_id) === Number(currentUser.id)) {
            const senderId = Number(data.user_id);
            if (myMutedChats && !myMutedChats.includes(senderId.toString())) {
              unreadCounts[senderId] = (unreadCounts[senderId] || 0) + 1;
              updateUnreadBadgesUI();
              showDesktopNotification(data.username, data.content);
            }
          } else if (!data.recipient_id && Number(data.user_id) !== Number(currentUser.id)) {
            if (myMutedChats && !myMutedChats.includes('global') && !myMutedChats.includes(data.user_id.toString())) {
              unreadCounts['global'] = (unreadCounts['global'] || 0) + 1;
              updateUnreadBadgesUI();
              showDesktopNotification(`Global: ${data.username}`, data.content);
            }
          }

          if (!data.recipient_id && currentUser && currentUser.role === 'super_admin') {
            const rawMsgId = data.id || data.messageId;
            if (rawMsgId && !adminGlobalMessages.some(m => Number(m.id) === Number(rawMsgId))) {
              adminGlobalMessages.unshift(data);
              const chatListEl = document.getElementById('adminGlobalChatList');
              if (chatListEl) {
                const emptyEl = chatListEl.querySelector('.admin-chat-feed-empty, .admin-chat-feed-loading');
                if (emptyEl) emptyEl.remove();
                const timeStr = data.created_at ? new Date(data.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now';
                const feedItem = document.createElement('div');
                feedItem.className = 'admin-chat-feed-item just-added';
                feedItem.dataset.adminMsgId = rawMsgId;
                feedItem.innerHTML = `
                  <div class="admin-chat-item-main">
                    <div class="admin-chat-avatar">
                      ${renderAvatarHTML(data.avatar, data.username, "no-hover")}
                    </div>
                    <div class="admin-chat-content-wrap">
                      <div class="admin-chat-author-line">
                        <span class="admin-chat-username">@${escapeHtml(data.username)}</span>
                        <span class="admin-chat-uid">ID: ${data.user_id}</span>
                        <span class="admin-chat-time">${timeStr}</span>
                      </div>
                      <div class="admin-chat-text">${escapeHtml(data.content || '')}</div>
                    </div>
                  </div>
                  <button type="button" class="admin-chat-del-btn" onclick="window.adminDeleteGlobalMessage(${rawMsgId})" title="Delete message">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                    <span>Delete</span>
                  </button>
                `;
                chatListEl.prepend(feedItem);
              }
            }
          }

          if (Number(data.user_id) !== Number(currentUser.id)) {
            let targetCheck = data.recipient_id ? data.user_id.toString() : 'global';
            if (myMutedChats && !myMutedChats.includes(targetCheck) && !myMutedChats.includes(data.user_id.toString())) {
              playSound('receive');
            }
          }
        } else if (data.type === 'msg_status_update') {
          if (data.status === 'read' || data.status === 'delivered') {
            const rawIds = Array.isArray(data.message_ids) ? data.message_ids : (data.messageId ? [data.messageId] : []);
            
            if (rawIds.length > 0) {
              rawIds.forEach(id => {
                const card = document.querySelector(`.message-card[data-msg-id="${id}"]`);
                if (card && card.classList.contains('outgoing')) {
                  const icon = card.querySelector('.msg-status-icon');
                  if (icon) {
                    if (data.status === 'read') {
                      setStatusIconElement(icon, 'read');
                    } else if (data.status === 'delivered' && !icon.classList.contains('read')) {
                      setStatusIconElement(icon, 'delivered');
                    }
                  }
                }
              });
            }
          }
        } else if (data.type === 'edit_message') {
          const card = document.querySelector(`.message-card[data-msg-id="${data.messageId}"]`);
          if (card) {
            const bubble = card.querySelector('.msg-bubble');
            if (bubble) {
              bubble.textContent = data.newContent;
              let editedTag = card.querySelector('.edited-badge');
              if (!editedTag) {
                editedTag = document.createElement('span');
                editedTag.className = 'edited-badge';
                editedTag.textContent = '(edited)';
                card.querySelector('.msg-header').appendChild(editedTag);
              }
            }
          }
        } else if (data.type === 'update_reactions') {
          updateMessageReactionsDOM(data.messageId, data.reactions);
        } else if (data.type === 'update_pinned') {
          const card = document.querySelector(`.message-card[data-msg-id="${data.messageId}"]`);
          const isPinned = data.is_pinned ? 1 : 0;
          if (card) {
            card.dataset.isPinned = isPinned;
            if (card._msgData) card._msgData.is_pinned = isPinned;
            const pinBtn = card.querySelector('.msg-pin-btn');
            if (pinBtn) pinBtn.title = isPinned ? 'Unpin Message' : 'Pin Message';
          }
          if (isPinned && pinnedBanner) {
            if (pinnedTextSnippet) {
              pinnedTextSnippet.textContent = data.content
                || (card && card._msgData && card._msgData.content) 
                || (card && card.querySelector('.msg-bubble')?.textContent) 
                || 'Pinned message';
            }
            showElement(pinnedBanner);
            if (window.MotionFX) MotionFX.pulseConfirm(pinnedBanner);
          } else if (!isPinned && pinnedBanner) {
            const otherPinned = document.querySelector('.message-card[data-is-pinned="1"]');
            if (otherPinned && pinnedTextSnippet) {
              pinnedTextSnippet.textContent = otherPinned._msgData?.content || 'Pinned message';
              showElement(pinnedBanner);
            } else {
              hideElement(pinnedBanner);
            }
          }
        } else if (data.type === 'delete_message') {
          removeMessageFromDOM(data.messageId);
          if (currentUser && currentUser.role === 'super_admin') {
            adminGlobalMessages = adminGlobalMessages.filter(m => Number(m.id) !== Number(data.messageId));
            const adminFeedItem = document.querySelector(`.admin-chat-feed-item[data-admin-msg-id="${data.messageId}"]`);
            if (adminFeedItem) adminFeedItem.remove();
            if (adminGlobalMessages.length === 0) renderAdminGlobalMessages();
          }
        } else if (data.type === 'presence') {
          if (currentUser && currentUser.role === 'super_admin') {
            const elActive = document.getElementById('adminStatActiveUsers');
            if (elActive && data.onlineUsers) elActive.textContent = data.onlineUsers.length;
          }
          updateOnlineUsers(data.onlineUsers);
        } else if (data.type === 'user_profile_updated') {
          const updatedId = Number(data.userId);
          const cachedUser = allRegisteredUsers.find(u => Number(u.id) === updatedId);
          if (cachedUser) {
            if (data.avatar) cachedUser.avatar = data.avatar;
            if (data.bio) cachedUser.bio = data.bio;
          }
          if (data.onlineUsers) {
            updateOnlineUsers(data.onlineUsers);
          } else {
            updateOnlineUsers();
          }

          if (activeRecipient && Number(activeRecipient.id) === updatedId) {
            if (data.avatar) activeRecipient.avatar = data.avatar;
            if (data.bio) activeRecipient.bio = data.bio;
            const roomAvatarEl = document.getElementById('roomAvatar');
            if (roomAvatarEl && data.avatar) {
              roomAvatarEl.innerHTML = renderAvatarHTML(data.avatar, data.username || activeRecipient.username);
            }
          }
        } else if (data.type === 'typing') {
          handleTypingEvent(data);
        } else if (data.type === 'user_banned') {
          if (currentUser && Number(data.userId) === Number(currentUser.id)) {
            performLogout();
            showAlert('Your account has been suspended by administrator.', 'error');
          } else if (currentUser && currentUser.role === 'super_admin') {
            refreshAdminConsoleData();
          }
        } else if (data.type === 'session_revoked') {
          if (currentUser && Number(data.userId) === Number(currentUser.id) && currentUser.sessionId === data.sessionId) {
            performLogout();
            showAlert('This session was terminated from another device.', 'error');
          }
        } else if (data.type === 'all_other_sessions_terminated') {
          if (currentUser && Number(data.userId) === Number(currentUser.id) && currentUser.sessionId !== data.keepSessionId) {
            performLogout();
            showAlert('All other active sessions were logged out.', 'info');
          }
        } else if (data.type === 'contact_request_received') {
          if (currentUser && Number(data.toUserId) === Number(currentUser.id)) {
            playSound('incoming');
            showAlert(`New chat request from @${data.requester.username}!`, 'info');
            fetchUserContacts();
            if (typeof window.triggerRenderSearchResults === 'function') window.triggerRenderSearchResults();
          }
        } else if (data.type === 'contact_request_accepted') {
          if (currentUser && (Number(data.user1) === Number(currentUser.id) || Number(data.user2) === Number(currentUser.id))) {
            playSound('join');
            showAlert('Chat request accepted! Contact added to your messages.', 'success');
            fetchUserContacts();
          }
        } else if (data.type === 'contact_removed') {
          if (currentUser && (Number(data.user1) === Number(currentUser.id) || Number(data.user2) === Number(currentUser.id))) {
            fetchUserContacts();
          }
        } else if (data.type === 'contact_request_cancelled') {
          if (currentUser && Number(data.recipient_id) === Number(currentUser.id)) {
            fetchUserContacts();
            if (pendingRequestsModal && pendingRequestsModal.style.display !== 'none') {
              renderPendingRequests();
            }
          }
        } else if (data.type === 'contact_request_declined') {
          if (currentUser && Number(data.requester_id) === Number(currentUser.id)) {
            showAlert('Your chat request was declined.', 'info');
            outgoingContactRequests = outgoingContactRequests.filter(r => Number(r.id) !== Number(data.recipient_id));
            fetchUserContacts();
            renderContactSearchResults();
          }
        } else if (data.type === 'error' || data.type === 'rate_limit_exceeded') {
          failSend(data.client_temp_id, data.type === 'rate_limit_exceeded' ? 'Rate limited' : 'Not sent');
          if (data.message) showAlert(data.message, 'error');
        }
      } catch (e) {
        console.error('Error handling WS message:', e);
      }
    };

    ws.onclose = event => {
      if (socket !== ws) return;
      if (event.code === 4401 || event.code === 4403) return performLogout();
      isWSAuthenticated = false;
      for (const entry of pendingSends.values()) clearTimeout(entry.timeout);
      if (pingInterval) clearInterval(pingInterval);
      reconnecting = true;
      if (!wsReconnectTimer && authToken) {
        wsReconnectTimer = setTimeout(() => {
          wsReconnectTimer = null;
          connectWebSocket();
        }, 3000);
      }
    };
  };

  const deleteMessage = async (messageId) => {
    try {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'delete_message',
          messageId: messageId
        }));
      } else {
        await fetch(`/api/messages/${messageId}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
      }
      removeMessageFromDOM(messageId);
      playSound('delete');
    } catch (err) {
      console.error('Failed to delete message:', err);
    }
  };

  const editMessage = (messageId, currentContent) => {
    const newContent = prompt('Edit your message:', currentContent);
    if (!newContent || newContent.trim() === currentContent) return;

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'edit_message',
        messageId: messageId,
        newContent: newContent.trim()
      }));
    }
  };

  
  // Reaction Micro-Particle Physics Burst
  const triggerReactionBurst = (targetEl, emoji) => {
    if (!targetEl || !emoji) return;
    const rect = targetEl.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;

    const particleCount = 6;
    for (let i = 0; i < particleCount; i++) {
      const p = document.createElement('div');
      p.className = 'reaction-burst-particle';
      p.textContent = emoji;

      const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.4;
      const dist1 = Math.random() * 35 + 25;
      const dist2 = dist1 + Math.random() * 30 + 15;

      p.style.left = `${originX}px`;
      p.style.top = `${originY}px`;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist1}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist1 - 15}px`);
      p.style.setProperty('--dx2', `${Math.cos(angle) * dist2}px`);
      p.style.setProperty('--dy2', `${Math.sin(angle) * dist2 - 35}px`);
      p.style.setProperty('--rot', `${(Math.random() - 0.5) * 45}deg`);
      p.style.setProperty('--rot2', `${(Math.random() - 0.5) * 90}deg`);

      document.body.appendChild(p);
      setTimeout(() => p.remove(), 700);
    }
  };

  const toggleReaction = (messageId, emoji) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'toggle_reaction',
        messageId: messageId,
        emoji: emoji
      }));
    }
  };

  const togglePinMessage = (messageId) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'toggle_pin',
        messageId: messageId
      }));
    }
  };

  const getStatusIconSvg = (status) => {
    if (status === 'sending') {
      return '<svg class="status-svg status-sending-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 14"></polyline></svg>';
    }
    if (status === 'delivered' || status === 'read') {
      return '<svg class="status-svg status-double-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="check-draw-path" d="M2.5 13l4.2 4.2L15.5 7.5"></path><path class="check-draw-path check-draw-second" d="M9.5 13.5l3.7 3.7L21.5 7.5"></path></svg>';
    }
    return '<svg class="status-svg status-single-check" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="check-draw-path" d="M4.5 12.75l4.8 4.8L19.5 6.75"></path></svg>';
  };

  const setStatusIconElement = (iconEl, nextStatus) => {
    if (!iconEl) return;
    const normalized = nextStatus || 'sent';
    const prevStatus = iconEl.dataset.status;
    if (prevStatus === normalized) return;
    iconEl.dataset.status = normalized;
    iconEl.classList.remove('sending', 'sent', 'delivered', 'read');
    iconEl.classList.add(normalized);
    iconEl.title = normalized.toUpperCase();
    iconEl.innerHTML = getStatusIconSvg(normalized);
    if (normalized === 'read' && window.MotionFX) {
      MotionFX.pulseConfirm(iconEl);
    }
  };

  const attachMessageExpiryTimer = (msgCard, msgId, expiresAt) => {
    if (!msgCard || !expiresAt) return;
    const remainingMs = new Date(expiresAt).getTime() - Date.now();
    if (remainingMs <= 0) return;
    const headerEl = msgCard.querySelector('.msg-header');
    let badgeEl = msgCard.querySelector('.timer-badge');
    if (!badgeEl && headerEl) {
      badgeEl = document.createElement('span');
      badgeEl.className = 'timer-badge';
      badgeEl.id = `timerBadge_${msgId}`;
      badgeEl.textContent = `⏱️ ${Math.ceil(remainingMs / 1000)}s`;
      const optionsBtn = headerEl.querySelector('.msg-options-trigger-btn');
      if (optionsBtn) headerEl.insertBefore(badgeEl, optionsBtn);
      else headerEl.appendChild(badgeEl);
    }
    if (msgCard._expiryTimerId) clearInterval(msgCard._expiryTimerId);
    msgCard._expiryTimerId = setInterval(() => {
      const updatedRemaining = new Date(expiresAt).getTime() - Date.now();
      const targetId = msgCard.dataset.msgId || msgId;
      if (updatedRemaining <= 0) {
        clearInterval(msgCard._expiryTimerId);
        removeMessageFromDOM(targetId);
      } else if (badgeEl) {
        badgeEl.textContent = `⏱️ ${Math.ceil(updatedRemaining / 1000)}s`;
      }
    }, 1000);
  };

  const updateMessageReactionsDOM = (messageId, reactionsObj) => {
    const card = document.querySelector(`.message-card[data-msg-id="${messageId}"]`);
    if (!card) return;

    let rxContainer = card.querySelector('.reactions-container');
    if (!rxContainer) {
      rxContainer = document.createElement('div');
      rxContainer.className = 'reactions-container';
      card.querySelector('.msg-body').appendChild(rxContainer);
    }

    const existingBadges = new Map();
    rxContainer.querySelectorAll('.reaction-badge').forEach((b) => {
      if (b.dataset.emoji) existingBadges.set(b.dataset.emoji, b);
    });

    const activeEmojis = new Set();
    for (const [emoji, users] of Object.entries(reactionsObj || {})) {
      if (users && users.length > 0) {
        activeEmojis.add(emoji);
        const isMine = users.includes(currentUser.username);
        const existing = existingBadges.get(emoji);
        if (existing) {
          existing.className = `reaction-badge ${isMine ? 'active' : ''}`;
          existing.title = `Reacted by ${users.join(', ')}`;
          const countEl = existing.querySelector('.reaction-count');
          if (countEl && countEl.textContent !== String(users.length)) {
            if (window.MotionFX) MotionFX.tickNumber(countEl, users.length);
            else countEl.textContent = String(users.length);
            if (window.MotionFX) MotionFX.pulseConfirm(existing);
          }
        } else {
          const badge = document.createElement('div');
          badge.className = `reaction-badge ${isMine ? 'active' : ''}`;
          badge.dataset.emoji = emoji;
          badge.title = `Reacted by ${users.join(', ')}`;
          badge.innerHTML = `<span>${emoji}</span> <span class="reaction-count">${users.length}</span>`;
          badge.addEventListener('click', () => toggleReaction(messageId, emoji));
          rxContainer.appendChild(badge);
          if (window.MotionFX) MotionFX.pulseConfirm(badge);
        }
      }
    }

    existingBadges.forEach((badgeEl, emoji) => {
      if (!activeEmojis.has(emoji)) badgeEl.remove();
    });
  };

  const removeMessageFromDOM = (messageId) => {
    const card = document.querySelector(`.message-card[data-msg-id="${messageId}"]`);
    if (card) {
      if (card._expiryTimerId) clearInterval(card._expiryTimerId);
      const wasPinned = card.dataset.isPinned === '1';

      if (window.MotionFX && MotionFX.prefersReduced()) {
        card.remove();
      } else {
        const startHeight = card.offsetHeight;
        card.style.boxSizing = 'border-box';
        card.style.height = `${startHeight}px`;
        card.style.overflow = 'hidden';
        card.style.transformOrigin = 'center top';
        card.style.pointerEvents = 'none';
        void card.offsetHeight;

        card.style.transition = 'height 0.28s cubic-bezier(0.16, 1, 0.3, 1), margin-top 0.28s ease, margin-bottom 0.28s ease, padding-top 0.28s ease, padding-bottom 0.28s ease, opacity 0.2s ease, transform 0.26s cubic-bezier(0.16, 1, 0.3, 1)';
        card.style.height = '0px';
        card.style.marginTop = '0px';
        card.style.marginBottom = '0px';
        card.style.paddingTop = '0px';
        card.style.paddingBottom = '0px';
        card.style.opacity = '0';
        card.style.transform = 'scale(0.92)';
        card.classList.add('removing');
        setTimeout(() => { if (card.parentNode) card.remove(); }, 290);
      }

      if (wasPinned) {
        const nextPinned = document.querySelector(`.message-card[data-is-pinned="1"]:not([data-msg-id="${messageId}"])`);
        if (nextPinned) {
          if (pinnedTextSnippet) {
            pinnedTextSnippet.textContent = nextPinned._msgData?.content || nextPinned.querySelector('.msg-bubble')?.textContent || 'Pinned message';
          }
          showElement(pinnedBanner);
        } else {
          hideElement(pinnedBanner);
        }
      }
    }
  };

  
  // Liquid Glass Context Menu Management
  const msgContextMenu = document.getElementById('msgContextMenu');
  const msgContextMenuOverlay = document.getElementById('msgContextMenuOverlay');
  const msgContextMenuCard = document.getElementById('msgContextMenuCard');
  let activeContextMsg = null;

  const closeMessageContextMenu = () => {
    if (msgContextMenu) {
      msgContextMenu.style.display = 'none';
      msgContextMenu.classList.add('hidden');
    }
    activeContextMsg = null;
  };

  if (msgContextMenuOverlay) {
    msgContextMenuOverlay.addEventListener('click', closeMessageContextMenu);
  }

  
  // Language & Translation State
  const langNames = {
    en: 'English', hi: 'Hindi (हिन्दी)', bn: 'Bengali (বাংলা)', mr: 'Marathi (मराठी)',
    te: 'Telugu (తెలుగు)', ta: 'Tamil (தமிழ்)', gu: 'Gujarati (ગુજરાતી)', pa: 'Punjabi (ਪੰਜਾਬੀ)',
    ur: 'Urdu (اردو)', es: 'Spanish (Español)', fr: 'French (Français)', de: 'German (Deutsch)',
    ja: 'Japanese (日本語)', zh: 'Chinese (中文)', ru: 'Russian (Русский)', ar: 'Arabic (العربية)',
    pt: 'Portuguese (Português)'
  };
  let targetLanguage = localStorage.getItem('schat_target_lang') || 'en';
  let autoTranslateEnabled = localStorage.getItem('schat_auto_translate') === 'true';

  const langModal = document.getElementById('langModal');
  const closeLangBtn = document.getElementById('closeLangBtn');
  const dropdownLangBtn = document.getElementById('dropdownLangBtn');
  const dropdownLangValue = document.getElementById('dropdownLangValue');
  const dropdownAutoTranslateBtn = document.getElementById('dropdownAutoTranslateBtn');
  const dropdownAutoTranslateValue = document.getElementById('dropdownAutoTranslateValue');
  const ctxTranslateBtn = document.getElementById('ctxTranslateBtn');

  const updateLangUI = () => {
    if (dropdownLangValue) dropdownLangValue.textContent = (langNames[targetLanguage] || 'English').split(' ')[0];
    if (dropdownAutoTranslateValue) dropdownAutoTranslateValue.textContent = autoTranslateEnabled ? 'On' : 'Off';
    document.querySelectorAll('.lang-opt-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === targetLanguage);
    });
  };
  updateLangUI();

  const openLangModal = () => {
    if (langModal) {
      showElement(langModal);
      const langCard = langModal.querySelector('.modal-card');
      if (langCard) MotionFX.popIn(langCard);
      closeOptionsDropdown();
    }
  };
  const closeLangModal = () => {
    if (langModal) hideElement(langModal);
  };

  if (dropdownLangBtn) dropdownLangBtn.addEventListener('click', openLangModal);
  if (closeLangBtn) closeLangBtn.addEventListener('click', closeLangModal);

  if (dropdownAutoTranslateBtn) {
    dropdownAutoTranslateBtn.addEventListener('click', () => {
      autoTranslateEnabled = !autoTranslateEnabled;
      localStorage.setItem('schat_auto_translate', autoTranslateEnabled ? 'true' : 'false');
      updateLangUI();
      showAlert(`Auto-Translate ${autoTranslateEnabled ? 'Enabled' : 'Disabled'}`, 'success');
      closeOptionsDropdown();
    });
  }

  document.querySelectorAll('.lang-opt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      targetLanguage = btn.dataset.lang || 'en';
      localStorage.setItem('schat_target_lang', targetLanguage);
      updateLangUI();
      closeLangModal();
      showAlert(`Translation language set to ${btn.dataset.name || targetLanguage}`, 'success');
    });
  });

  // Message Translation Handler
  const translateMessageCard = async (card, text, targetLang = targetLanguage) => {
    if (!card || !text) return;
    const bubble = card.querySelector('.msg-bubble');
    if (!bubble) return;

    let existingBox = bubble.querySelector('.msg-translation-box');
    if (existingBox) existingBox.remove();

    const loadingBox = document.createElement('div');
    loadingBox.className = 'msg-translation-box';
    loadingBox.innerHTML = `
      <div class="translation-header">
        <span class="translation-tag">🌐 Translating to ${(langNames[targetLang] || targetLang).split(' ')[0]}...</span>
      </div>
    `;
    bubble.appendChild(loadingBox);

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ text, targetLang })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Translation failed');

      loadingBox.innerHTML = `
        <div class="translation-header">
          <span class="translation-tag">🌐 ${(langNames[targetLang] || targetLang).split(' ')[0]}</span>
          <button class="close-translation-btn" title="Hide translation">✕</button>
        </div>
        <div class="translation-content">${escapeHtml(data.translatedText || text)}</div>
      `;

      const closeBtn = loadingBox.querySelector('.close-translation-btn');
      if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          loadingBox.remove();
        });
      }
    } catch (err) {
      loadingBox.innerHTML = `
        <div class="translation-header">
          <span class="translation-tag" style="color: var(--danger-color);">⚠️ Translation Error</span>
          <button class="close-translation-btn">✕</button>
        </div>
        <div class="translation-content" style="font-size:0.8rem; color: var(--text-dim);">Unable to translate message at this time.</div>
      `;
      const closeBtn = loadingBox.querySelector('.close-translation-btn');
      if (closeBtn) closeBtn.addEventListener('click', () => loadingBox.remove());
    }
  };

  const openMessageContextMenu = (e, msg, msgCard, isOutgoing) => {
    if (e && e.preventDefault) e.preventDefault();
    activeContextMsg = { msg, msgCard, isOutgoing };

    const isMedia = msg.content && (msg.content.startsWith('[AUDIO]') || msg.content.startsWith('data:audio/') || msg.content.startsWith('[IMAGE]') || msg.content.startsWith('[FILE]'));

    const ownerElements = msgContextMenuCard ? msgContextMenuCard.querySelectorAll('.owner-only') : [];
    ownerElements.forEach(el => {
      if (el.id === 'ctxEditBtn') {
        el.style.display = (!isMedia && (isOutgoing || currentUser.role === 'super_admin')) ? 'flex' : 'none';
      } else {
        el.style.display = (isOutgoing || currentUser.role === 'super_admin') ? 'flex' : 'none';
      }
    });

    const ctxTranslateBtn = document.getElementById('ctxTranslateBtn');
    const ctxCopyBtn = document.getElementById('ctxCopyBtn');
    const ctxDownloadBtn = document.getElementById('ctxDownloadBtn');
    if (ctxTranslateBtn) ctxTranslateBtn.style.display = isMedia ? 'none' : 'flex';
    if (ctxCopyBtn) ctxCopyBtn.style.display = isMedia ? 'none' : 'flex';
    if (ctxDownloadBtn) ctxDownloadBtn.style.display = isMedia ? 'flex' : 'none';

    const isPinned = Number(msgCard ? (msgCard.dataset.isPinned || msg.is_pinned) : msg.is_pinned) === 1;
    const ctxPinLabel = document.getElementById('ctxPinLabel');
    if (ctxPinLabel) {
      ctxPinLabel.textContent = isPinned ? 'Unpin Message' : 'Pin Message';
    }

    let clientX = window.innerWidth / 2;
    let clientY = window.innerHeight / 2;

    if (e) {
      if (e.clientX !== undefined && e.clientX !== 0) clientX = e.clientX;
      else if (e.touches && e.touches[0]) clientX = e.touches[0].clientX;

      if (e.clientY !== undefined && e.clientY !== 0) clientY = e.clientY;
      else if (e.touches && e.touches[0]) clientY = e.touches[0].clientY;
    }

    if (msgContextMenu) {
      // 1. Make visible first to measure actual dimensions
      msgContextMenu.style.display = '';
      msgContextMenu.classList.remove('hidden');

      if (msgContextMenuCard) {
        const actualWidth = msgContextMenuCard.offsetWidth || 260;
        const actualHeight = msgContextMenuCard.offsetHeight || 320;

        // 2. Calculate initial position
        let posX = clientX - actualWidth / 2;
        let posY = clientY - 40;

        // 3. Clamp to screen bounds dynamically
        if (posX < 12) posX = 12;
        if (posX + actualWidth > window.innerWidth - 12) posX = window.innerWidth - actualWidth - 12;

        if (posY < 12) posY = 12;
        if (posY + actualHeight > window.innerHeight - 12) {
          posY = window.innerHeight - actualHeight - 12;
          if (posY < 12) posY = 12; // Prevent overlapping top edge on very small screens
        }

        // 4. Apply precise coordinates
        msgContextMenuCard.style.left = `${posX}px`;
        msgContextMenuCard.style.top = `${posY}px`;

        MotionFX.popIn(msgContextMenuCard);
      }
    }
  };

  // Quick Reactions in Context Menu
  const quickRxBtns = document.querySelectorAll('.quick-rx-btn');
  quickRxBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!activeContextMsg) return;
      const emoji = btn.dataset.emoji;
      triggerReactionBurst(btn, emoji);
      toggleReaction(activeContextMsg.msg.id, emoji);
      closeMessageContextMenu();
    });
  });

  // Action Items in Context Menu
  const ctxReplyBtn = document.getElementById('ctxReplyBtn');
  const ctxCopyBtn = document.getElementById('ctxCopyBtn');
  const ctxPinBtn = document.getElementById('ctxPinBtn');
  const ctxEditBtn = document.getElementById('ctxEditBtn');
  const ctxDeleteBtn = document.getElementById('ctxDeleteBtn');

    if (ctxTranslateBtn) {
    ctxTranslateBtn.addEventListener('click', () => {
      if (!activeContextMsg) return;
      const { msg, msgCard } = activeContextMsg;
      closeMessageContextMenu();
      translateMessageCard(msgCard, msg.content, targetLanguage);
    });
  }

  if (ctxReplyBtn) {
    ctxReplyBtn.addEventListener('click', () => {
      if (!activeContextMsg) return;
      const { msg } = activeContextMsg;
      setReplyState(msg);
      closeMessageContextMenu();
    });
  }

  if (ctxCopyBtn) {
    ctxCopyBtn.addEventListener('click', () => {
      if (!activeContextMsg) return;
      const { msg, msgCard } = activeContextMsg;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msg.content);
        showAlert('Message text copied to clipboard!', 'success');
        if (msgCard && window.MotionFX) {
          MotionFX.pulseConfirm(msgCard.querySelector('.msg-bubble') || msgCard);
        }
      }
      closeMessageContextMenu();
    });
  }

  const ctxDownloadBtnGlobal = document.getElementById('ctxDownloadBtn');
  if (ctxDownloadBtnGlobal) {
    ctxDownloadBtnGlobal.addEventListener('click', async () => {
      if (!activeContextMsg) return;
      const { msg } = activeContextMsg;
      closeMessageContextMenu();
      
      let url = '';
      let extension = '';
      if (msg.content.startsWith('[AUDIO]')) {
        url = msg.content.substring(7);
        extension = 'webm';
      } else if (msg.content.startsWith('data:audio/')) {
        url = msg.content;
        extension = 'webm';
      } else if (msg.content.startsWith('[IMAGE]')) {
        url = msg.content.substring(7);
        extension = 'webp';
      } else if (msg.content.startsWith('[FILE]')) {
        const fileData = msg.content.substring(6);
        const splitIdx = fileData.indexOf('|');
        if (splitIdx !== -1) {
          url = fileData.substring(splitIdx + 1);
          extension = fileData.substring(0, splitIdx).split('.').pop() || 'file';
        } else {
          url = fileData;
          extension = 'file';
        }
      }
      
      if (!url) return;
      
      try {
        if (url.includes('cloudinary.com')) {
          const parts = url.split('/upload/');
          if (parts.length === 2) {
            url = parts[0] + '/upload/fl_attachment/' + parts[1];
          }
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = "SChat_Media_" + Date.now() + "." + extension;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (err) {
        console.error('Failed to download media', err);
        showAlert('Failed to download media file', 'error');
      }
    });
  }


  if (ctxPinBtn) {
    ctxPinBtn.addEventListener('click', () => {
      if (!activeContextMsg) return;
      const { msg } = activeContextMsg;
      togglePinMessage(msg.id);
      closeMessageContextMenu();
    });
  }

  if (ctxEditBtn) {
    ctxEditBtn.addEventListener('click', () => {
      if (!activeContextMsg) return;
      const { msgCard } = activeContextMsg;
      closeMessageContextMenu();
      const editBtn = msgCard.querySelector('.msg-edit-btn');
      if (editBtn) editBtn.click();
    });
  }

  if (ctxDeleteBtn) {
    ctxDeleteBtn.addEventListener('click', () => {
      if (!activeContextMsg) return;
      const { msg } = activeContextMsg;
      closeMessageContextMenu();
      deleteMessage(msg.id);
    });
  }


  const messageClock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
  const renderMessage = (msg, { animateEnter = true } = {}) => {
    const msgUniqueId = msg.id || `temp_${Date.now()}_${Math.floor(Math.random() * 100000)}`;

    if (msg.id && document.querySelector(`.message-card[data-msg-id="${msg.id}"]`)) {
      return;
    }

    // SQLite CURRENT_TIMESTAMP is UTC but lacks the ISO timezone suffix.
    const timestamp = msg.created_at;
    const msgDateObj = new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(timestamp)
      ? timestamp.replace(' ', 'T') + 'Z' : timestamp || Date.now());
    const msgDateStr = msgDateObj.toDateString();
    
    if (msgDateStr !== lastRenderedDate) {
      lastRenderedDate = msgDateStr;
      const dateDivider = document.createElement('div');
      dateDivider.className = 'date-divider';
      
      const today = new Date().toDateString();
      const yesterday = new Date(Date.now() - 86400000).toDateString();
      
      if (msgDateStr === today) {
        dateDivider.textContent = 'Today';
      } else if (msgDateStr === yesterday) {
        dateDivider.textContent = 'Yesterday';
      } else {
        dateDivider.textContent = msgDateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      }
      messagesFeed.appendChild(dateDivider);
    }
    
    const isOutgoing = Number(msg.user_id) === Number(currentUser.id);
    const msgCard = document.createElement('div');
    msgCard.className = `message-card ${isOutgoing ? 'outgoing' : 'incoming'}${msg.status === 'sending' ? ' msg-sending' : ''}`;
    msgCard.dataset.msgId = msgUniqueId;
    msgCard.dataset.recipientId = msg.recipient_id || '';
    msgCard.dataset.isPinned = msg.is_pinned ? '1' : '0';
    msgCard._msgData = msg;

    const timeFormatted = Number.isNaN(msgDateObj.getTime()) ? '' : messageClock.format(msgDateObj);

    const optionsTriggerHtml = `<button class="msg-options-trigger-btn" title="Message Options" aria-label="Message options">⋮</button>`;

    let statusIconHtml = '';
    if (isOutgoing) {
      const status = msg.status || 'sent';
      statusIconHtml = `<span class="msg-status-icon ${status}" data-status="${status}" title="${status.toUpperCase()}">${getStatusIconSvg(status)}</span>`;
    }

    const timerBadgeHtml = '';

    const isBlurredClass = msg.is_blurred ? 'blurred' : '';
    const editedBadgeHtml = msg.is_edited ? `<span class="edited-badge">(edited)</span>` : '';

    let replyBoxHtml = '';
    if (msg.reply_to_text) {
      replyBoxHtml = `
        <div class="msg-reply-box">
          <div class="msg-reply-user">↩️ Quoting @${escapeHtml(msg.reply_to_user || 'User')}</div>
          <div class="msg-reply-content">${escapeHtml(msg.reply_to_text)}</div>
        </div>
      `;
    }

    let contentHtml = '';
    let isAudio = false;
    let audioSrc = '';
    let isImage = false;
    let imageSrc = '';
    let isFile = false;
    let fileSrc = '';
    let fileName = '';
    
    if (msg.content) {
      if (msg.content.startsWith('data:audio/')) {
        isAudio = true;
        audioSrc = msg.content;
      } else if (msg.content.startsWith('[AUDIO]')) {
        isAudio = true;
        audioSrc = msg.content.substring(7); // Remove [AUDIO]
      } else if (msg.content.startsWith('[IMAGE]')) {
        isImage = true;
        imageSrc = msg.content.substring(7);
      } else if (msg.content.startsWith('[FILE]')) {
        isFile = true;
        const fileData = msg.content.substring(6);
        const splitIdx = fileData.indexOf('|');
        if (splitIdx !== -1) {
          fileName = fileData.substring(0, splitIdx);
          fileSrc = fileData.substring(splitIdx + 1);
        } else {
          fileSrc = fileData;
          fileName = 'Document';
        }
      }
    }

    if (isImage) {
      let blurUrl = imageSrc;
      let highResUrl = imageSrc;
      const uploadIdx = imageSrc.indexOf('/upload/');
      if (uploadIdx !== -1) {
        blurUrl = imageSrc.substring(0, uploadIdx + 8) + 'w_20,e_blur:200,f_auto,q_10/' + imageSrc.substring(uploadIdx + 8);
        highResUrl = imageSrc.substring(0, uploadIdx + 8) + 'w_1280,f_auto,q_auto/' + imageSrc.substring(uploadIdx + 8);
      }
      contentHtml = `<div class="image-wrapper blur-placeholder-container" style="background-image: url('${escapeHtml(blurUrl)}'); background-size: cover; border-radius: 12px; overflow: hidden; min-height: 150px; min-width: 150px;">
                       <img src="${escapeHtml(highResUrl)}" data-highres="${escapeHtml(highResUrl)}" class="msg-image fade-in-image lightbox-clickable" style="cursor: zoom-in; opacity: 0; transition: opacity 0.3s ease; width: 100%; height: auto; display: block;" alt="Image attachment" loading="lazy">
                     </div>`;
    } else if (isFile) {
      contentHtml = `
        <div class="msg-file-card" data-filesrc="${escapeHtml(fileSrc)}">
          <span class="msg-file-icon">📄</span>
          <div class="msg-file-details">
            <span class="msg-file-name">${escapeHtml(fileName)}</span>
            <span class="msg-file-size">Click to view/download</span>
          </div>
        </div>
      `;
    } else if (isAudio) {
      contentHtml = `
        <div class="audio-player-ui">
          <button class="play-pause-btn" aria-label="Play">▶</button>
          <div class="audio-progress-bar"><div class="audio-progress-fill"></div></div>
          <span class="audio-time">0:00</span>
          <audio src="${audioSrc}" style="display: none;" preload="metadata"></audio>
        </div>
      `;
    } else {
      contentHtml = '<span class="message-text">' + escapeHtml(msg.content || '') + '</span>';
    }

    msgCard.innerHTML = `
      <div class="msg-avatar">${renderAvatarHTML(msg.avatar, msg.username, "no-hover")}</div>
      <div class="msg-body">
        <div class="msg-header">
          <span class="msg-author">${isOutgoing ? 'You' : (msg.username || 'User')}</span>
          <span class="msg-time">${timeFormatted}</span>
          ${statusIconHtml}
          ${timerBadgeHtml}
          ${editedBadgeHtml}
          ${optionsTriggerHtml}
        </div>
        <div class="msg-bubble ${isBlurredClass}">
          ${replyBoxHtml}
          ${contentHtml}
        </div>
      </div>
    `;

    // Lightbox image click handler
    const imgEl = msgCard.querySelector('.lightbox-clickable');
    if (imgEl) {
      imgEl.addEventListener('load', () => { imgEl.style.opacity = '1'; });
      imgEl.addEventListener('error', () => {
        if (imgEl.parentElement) {
          imgEl.parentElement.style.backgroundImage = 'none';
          imgEl.parentElement.innerHTML = '<div style="padding: 30px 20px; text-align: center; color: var(--text-muted); background: var(--bg-hover);">📸 Media Archived<br><small style="font-size: 0.8em; opacity: 0.7;">Cache Expired</small></div>';
        }
      });
      imgEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const hr = imgEl.dataset.highres;
        if (hr && (hr.startsWith('https://') || hr.startsWith('http://') || hr.startsWith('data:'))) {
          openLightbox(hr, imgEl);
        }
      });
    }

    // Safe File Download handler
    const fileCard = msgCard.querySelector('.msg-file-card');
    if (fileCard) {
      fileCard.addEventListener('click', (e) => {
        e.stopPropagation();
        const fs = fileCard.dataset.filesrc;
        if (fs && (fs.startsWith('https://') || fs.startsWith('http://') || fs.startsWith('data:'))) {
          window.open(fs, '_blank', 'noopener,noreferrer');
        }
      });
    }

    const bubbleEl = msgCard.querySelector('.msg-bubble');
    if (msg.is_blurred && bubbleEl) {
      bubbleEl.addEventListener('click', () => {
        bubbleEl.classList.toggle('unmasked');
      });
    }

    // Audio Player Logic
    const audioUI = msgCard.querySelector('.audio-player-ui');
    if (audioUI) {
      const audioEl = audioUI.querySelector('audio');
      const playBtn = audioUI.querySelector('.play-pause-btn');
      const progressFill = audioUI.querySelector('.audio-progress-fill');
      const timeSpan = audioUI.querySelector('.audio-time');
      const progressBar = audioUI.querySelector('.audio-progress-bar');
      
      let isPlaying = false;
      
      const formatTime = (seconds) => {
        if (isNaN(seconds) || !isFinite(seconds)) return '0:00';
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
      };

      audioEl.addEventListener('loadedmetadata', () => {
        if (audioEl.duration && audioEl.duration !== Infinity) {
          timeSpan.textContent = formatTime(audioEl.duration);
        } else {
          // Chrome webm duration bug fallback
          audioEl.currentTime = 1e101; 
          audioEl.addEventListener('timeupdate', function getDuration() {
            audioEl.removeEventListener('timeupdate', getDuration);
            audioEl.currentTime = 0;
            timeSpan.textContent = formatTime(audioEl.duration);
          });
        }
      });

      audioEl.addEventListener('timeupdate', () => {
        if (audioEl.duration) {
          const percent = (audioEl.currentTime / audioEl.duration) * 100;
          progressFill.style.width = `${percent}%`;
          timeSpan.textContent = formatTime(audioEl.currentTime);
        }
      });

      audioEl.addEventListener('ended', () => {
        isPlaying = false;
        if (window.MotionFX) MotionFX.swapIcon(playBtn, '▶', { isText: true });
        else playBtn.textContent = '▶';
        progressFill.style.width = '0%';
        timeSpan.textContent = formatTime(audioEl.duration);
      });

      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isPlaying) {
          audioEl.pause();
          if (window.MotionFX) MotionFX.swapIcon(playBtn, '▶', { isText: true });
          else playBtn.textContent = '▶';
        } else {
          audioEl.play();
          if (window.MotionFX) MotionFX.swapIcon(playBtn, '⏸', { isText: true });
          else playBtn.textContent = '⏸';
        }
        isPlaying = !isPlaying;
      });

      progressBar.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!audioEl.duration) return;
        const rect = progressBar.getBoundingClientRect();
        const percent = (e.clientX - rect.left) / rect.width;
        audioEl.currentTime = percent * audioEl.duration;
      });
    }

    const deleteBtn = msgCard.querySelector('.msg-delete-btn');
    if (deleteBtn && msg.id) {
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteMessage(msg.id);
      });
    }

    const editBtn = msgCard.querySelector('.msg-edit-btn');
    if (editBtn && msg.id) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        editMessage(msg.id, msg.content);
      });
    }

    const pinBtn = msgCard.querySelector('.msg-pin-btn');
    if (pinBtn && msg.id) {
      pinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePinMessage(msg.id);
      });
    }

    const optTriggerBtn = msgCard.querySelector('.msg-options-trigger-btn');
    if (optTriggerBtn) {
      optTriggerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openMessageContextMenu(e, msg, msgCard, isOutgoing);
      });
    }

    // Right-Click Desktop & Long-Press / Swipe-to-Reply Mobile Listeners
    let longPressTimer = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let isSwiping = false;
    let hasTriggeredHaptic = false;

    msgCard.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openMessageContextMenu(e, msg, msgCard, isOutgoing);
    });

    msgCard.addEventListener('touchstart', (e) => {
      // Don't intercept clicks on interactive buttons, audio sliders, or clickable media
      if (e.target.closest('button, a, audio, .audio-player-ui, .lightbox-clickable, .audio-progress-bar')) {
        return;
      }
      if (!e.touches || !e.touches[0]) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      isSwiping = false;
      hasTriggeredHaptic = false;

      longPressTimer = setTimeout(() => {
        openMessageContextMenu(e, msg, msgCard, isOutgoing);
      }, 400);
    }, { passive: true });

    msgCard.addEventListener('touchmove', (e) => {
      if (!e.touches || !e.touches[0]) return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;

      // If predominantly vertical movement before horizontal, this is normal scrolling
      if (Math.abs(dy) > 10 && !isSwiping) {
        if (longPressTimer) clearTimeout(longPressTimer);
        return;
      }

      // Horizontal swipe to the right (swipe-to-reply)
      if (dx > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (longPressTimer) clearTimeout(longPressTimer);
        isSwiping = true;

        const clampedX = Math.min(dx * 0.45, 60);
        msgCard.style.transform = `translateX(${clampedX}px)`;

        if (clampedX >= 38 && !hasTriggeredHaptic) {
          hasTriggeredHaptic = true;
          if (navigator.vibrate) navigator.vibrate(8);
        }
      }
    }, { passive: true });

    const handleTouchEndOrCancel = (e) => {
      if (longPressTimer) clearTimeout(longPressTimer);
      if (isSwiping) {
        const finalDx = e.changedTouches && e.changedTouches[0] ? (e.changedTouches[0].clientX - touchStartX) : 0;
        if (finalDx * 0.45 >= 38 || hasTriggeredHaptic) {
          setReplyState(msg);
          const msgInput = document.getElementById('messageInput');
          if (msgInput) msgInput.focus();
        }

        // Animate smooth return to resting position
        msgCard.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1)';
        msgCard.style.transform = 'translateX(0px)';
        setTimeout(() => {
          msgCard.style.transition = '';
          msgCard.style.transform = '';
        }, 230);
      }
      isSwiping = false;
      hasTriggeredHaptic = false;
    };

    msgCard.addEventListener('touchend', handleTouchEndOrCancel, { passive: true });
    msgCard.addEventListener('touchcancel', handleTouchEndOrCancel, { passive: true });

    if (msg.expires_at) {
      attachMessageExpiryTimer(msgCard, msgUniqueId, msg.expires_at);
    }

    messagesFeed.appendChild(msgCard);
    
    if (animateEnter) {
      MotionFX.enterMessage(msgCard, isOutgoing);
    }

    if (msg.reactions) {
      let rx = {};
      try { rx = typeof msg.reactions === 'string' ? JSON.parse(msg.reactions) : msg.reactions; } catch(e){}
      updateMessageReactionsDOM(msg.id, rx);
    }

    if (msg.is_pinned && pinnedBanner) {
      pinnedTextSnippet.textContent = msg.content;
      showElement(pinnedBanner);
    }
  };

  if (unpinBtn) {
    unpinBtn.addEventListener('click', () => {
      const pinnedCard = document.querySelector('.message-card[data-is-pinned="1"]');
      if (pinnedCard) {
        togglePinMessage(pinnedCard.dataset.msgId);
      }
      if (pinnedTextSnippet) pinnedTextSnippet.textContent = '';
      if (pinnedBanner) hideElement(pinnedBanner);
    });
  }



  const jumpLatest = document.getElementById('jumpLatest');
  const isNearLatest = () => messagesFeed.scrollHeight - messagesFeed.clientHeight - messagesFeed.scrollTop < 80;
  const scrollToBottom = (instant = false) => {
    const scroll = () => messagesFeed.scrollTo({
      top: messagesFeed.scrollHeight,
      behavior: instant || MotionFX.prefersReduced() ? 'instant' : 'smooth'
    });
    if (instant) scroll();
    requestAnimationFrame(scroll);
  };
  jumpLatest.addEventListener('click', () => scrollToBottom(true));
  messagesFeed.addEventListener('scroll', () => { jumpLatest.hidden = isNearLatest(); }, { passive: true });

  // Keep growing inputs, replies and the mobile navigation outside the feed.
  const footer = messageForm.closest('.chat-footer');
  const header = document.querySelector('#viewChat .chat-header');
  const fitFeed = () => {
    if (!footer.offsetHeight) return;
    const follow = isNearLatest();
    messagesFeed.style.top = header.offsetHeight + 'px';
    messagesFeed.style.bottom = footer.offsetHeight + 'px';
    if (follow) scrollToBottom(true);
    else jumpLatest.hidden = false;
    scheduleReceipts();
  };
  const chatLayout = new ResizeObserver(fitFeed);
  chatLayout.observe(header);
  chatLayout.observe(footer);

  const updateOnlineUsers = (users = []) => {
    const searchTerm = filterInput ? filterInput.value : '';
    if (users && users.length > 0) {
      onlineUserIds = new Set(users.map(u => Number(u.id)));
    }
    
    MotionFX.tickNumber(onlineCountBadge, onlineUserIds.has(Number(currentUser.id)) ? onlineUserIds.size - 1 : onlineUserIds.size);
    onlineUsersList.innerHTML = '';
    
    const query = (searchTerm || '').toLowerCase().trim();

    const seen = new Set();
    let displayUsers = acceptedContacts.filter(u => {
      if (Number(u.id) === Number(currentUser.id)) return false;
      if (seen.has(Number(u.id))) return false;
      seen.add(Number(u.id));
      if (query) {
         return u.username.toLowerCase().includes(query);
      }
      return true;
    });

    if (displayUsers.length === 0) {
      if (query) {
        onlineUsersList.innerHTML = `<li class="online-user-item disabled"><span class="u-name">No contacts found</span></li>`;
      } else {
        onlineUsersList.innerHTML = `
          <li class="empty-contacts-prompt">
            <strong>Start a conversation</strong>
            <p>Find a friend by username to send a chat request.</p>
            <button type="button">Find contacts</button>
          </li>
        `;
        onlineUsersList.querySelector('button').onclick = () => showAppView('requests');
      }
      return;
    }

    const fragment = document.createDocumentFragment();
    displayUsers.forEach(u => {
      const isOnline = onlineUserIds.has(Number(u.id));
      const li = document.createElement('li');
      li.className = `online-user-item ${activeRecipient && Number(activeRecipient.id) === Number(u.id) ? 'active' : ''}`;
      li.dataset.userId = u.id;
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          li.click();
        }
      });

      const unreadCount = unreadCounts[u.id] || 0;
      const unreadBadgeHtml = unreadCount > 0 ? `<span class="unread-badge">${unreadCount}</span>` : '';
      const statusIndicatorHtml = `<span class="status-dot ${isOnline ? 'online' : 'offline'}"></span>`;

      li.innerHTML = `
        <div class="u-avatar-wrapper">
          ${renderAvatarHTML(u.avatar, u.username, "u-avatar", `openAvatarLightboxById(${u.id})`)}
          ${statusIndicatorHtml}
        </div>
        <span class="u-name">${escapeHtml(u.username)}</span>
        ${unreadBadgeHtml}
      `;

      li.addEventListener('click', () => {
        if (typeof showAppView === 'function') {
          showAppView('dm', u);
        } else {
          switchChatTab(u);
        }
      });

      li.addEventListener('contextmenu', handleChannelContextMenu);
      let userLongPressTimer = null;
      li.addEventListener('touchstart', (e) => {
        userLongPressTimer = setTimeout(() => handleChannelContextMenu(e), 500);
      }, { passive: true });
      li.addEventListener('touchend', () => clearTimeout(userLongPressTimer));
      li.addEventListener('touchmove', () => clearTimeout(userLongPressTimer));

      fragment.appendChild(li);
    });
    onlineUsersList.appendChild(fragment);
  };

  
  // ==========================================
  // ACTIVE SESSIONS & DEVICE MANAGEMENT LOGIC
  // ==========================================
  const sessionsModal = document.getElementById('sessionsModal');
  const openSessionsModalBtn = document.getElementById('openSessionsModalBtn');
  const closeSessionsModal = document.getElementById('closeSessionsModal');
  const sessionsList = document.getElementById('sessionsList');
  const revokeAllOtherSessionsBtn = document.getElementById('revokeAllOtherSessionsBtn');

  
  const headerSessionsBtn = document.getElementById('headerSessionsBtn');
  if (headerSessionsBtn) {
    headerSessionsBtn.addEventListener('click', () => {
      if (sessionsModal) {
        showElement(sessionsModal);
        fetchUserSessions();
      }
    });
  }

  if (openSessionsModalBtn) {
    openSessionsModalBtn.addEventListener('click', () => {
      if (profileModal) hideElement(profileModal);
      if (sessionsModal) {
        showElement(sessionsModal);
        fetchUserSessions();
      }
    });
  }

  
  let cameFromProfileSettings = false;
  const openSessionsFromProfileBtn = document.getElementById('openSessionsFromProfileBtn');
  const backToProfileSettingsBtn = document.getElementById('backToProfileSettingsBtn');

  if (openSessionsFromProfileBtn && sessionsModal) {
    openSessionsFromProfileBtn.addEventListener('click', () => {
      cameFromProfileSettings = true;
      if (profileModal) hideElement(profileModal);
      if (backToProfileSettingsBtn) {
        backToProfileSettingsBtn.style.display = 'inline-block';
        backToProfileSettingsBtn.classList.remove('hidden');
      }
      showElement(sessionsModal);
      fetchUserSessions();
    });
  }

  if (backToProfileSettingsBtn && sessionsModal && profileModal) {
    backToProfileSettingsBtn.addEventListener('click', () => {
      hideElement(sessionsModal);
      showElement(profileModal);
    });
  }

  if (closeSessionsModal && sessionsModal) {
    closeSessionsModal.addEventListener('click', () => hideElement(sessionsModal));
  }

  async function fetchUserSessions() {
    if (!sessionsList) return;
    sessionsList.innerHTML = '<div style="text-align:center; padding: 1.5rem; color: var(--text-muted);">Loading active sessions...</div>';
    try {
      const res = await fetch('/api/sessions', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        const sessions = data.sessions || [];
        if (sessions.length === 0) {
          sessionsList.innerHTML = '<div style="text-align:center; padding: 1rem; color: var(--text-muted);">No active sessions found.</div>';
          return;
        }
        sessionsList.innerHTML = sessions.map(s => {
          const isCurrent = Boolean(s.is_current);
          const icon = s.device.includes('Mobile') || s.device.includes('Android') || s.device.includes('iOS') ? '📱' : '💻';
          const lastActiveDate = new Date(s.last_active || s.created_at).toLocaleString([], {
            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
          });

          const actionBtn = isCurrent
            ? '<span class="current-badge">This Device</span>'
            : `<button type="button" class="btn-danger-outline" style="font-size: 0.75rem; padding: 4px 10px; border-radius: 6px; cursor: pointer;" onclick="revokeSession('${s.session_id}')">Revoke</button>`;

          return `
            <div class="session-card ${isCurrent ? 'is-current-session' : ''}">
              <div style="display: flex; align-items: center;">
                <div class="session-icon">${icon}</div>
                <div class="session-details">
                  <div class="session-title">
                    ${escapeHtml(s.device)}
                    <span style="font-size: 0.78rem; font-weight: 500; opacity: 0.85;">— ${escapeHtml(s.browser)}</span>
                  </div>
                  <div class="session-meta">
                    IP: ${escapeHtml(s.ip_address)} • Last active: ${lastActiveDate}
                  </div>
                </div>
              </div>
              <div>
                ${actionBtn}
              </div>
            </div>
          `;
        }).join('');
      } else {
        sessionsList.innerHTML = '<div style="color: #ef4444; text-align:center; padding: 1rem;">Failed to load sessions</div>';
      }
    } catch (e) {
      sessionsList.innerHTML = '<div style="color: #ef4444; text-align:center; padding: 1rem;">Network error</div>';
    }
  }

  window.revokeSession = async (sessionId) => {
    if (!confirm('Are you sure you want to terminate this remote session? That device will be immediately logged out.')) return;
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showAlert('Session terminated successfully.', 'success');
        fetchUserSessions();
      } else {
        const err = await res.json();
        showAlert(err.error || 'Failed to revoke session', 'error');
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

  if (revokeAllOtherSessionsBtn) {
    revokeAllOtherSessionsBtn.addEventListener('click', async () => {
      if (!confirm('Log out all other active devices? Only your current device will remain signed in.')) return;
      try {
        const res = await fetch('/api/sessions', {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        if (res.ok) {
          showAlert('All other devices have been logged out.', 'success');
          fetchUserSessions();
        } else {
          const err = await res.json();
          showAlert(err.error || 'Failed to revoke other sessions', 'error');
        }
      } catch (e) {
        showAlert('Network error', 'error');
      }
    });
  }


  // ==========================================
  // PRIVACY CONTACTS & CHAT REQUESTS LOGIC
  // ==========================================
  const addContactBtn = document.getElementById('addContactBtn');
  const addContactModal = document.getElementById('addContactModal');
  const closeAddContactModal = document.getElementById('closeAddContactModal');
  const contactSearchInput = document.getElementById('contactSearchInput');
  const contactSearchBtn = document.getElementById('contactSearchBtn');
  const contactSearchResults = document.getElementById('contactSearchResults');

  const pendingRequestsBtn = document.getElementById('pendingRequestsBtn');
  const pendingRequestsModal = document.getElementById('pendingRequestsModal');
  const closePendingRequestsModal = document.getElementById('closePendingRequestsModal');
  const pendingRequestsList = document.getElementById('pendingRequestsList');
  const requestsCountText = document.getElementById('requestsCountText');
  const ctxRemoveContactBtn = document.getElementById('ctxRemoveContactBtn');

  if (addContactBtn && addContactModal) {
    addContactBtn.addEventListener('click', () => {
      showElement(addContactModal);
      if (contactSearchInput) {
        contactSearchInput.value = '';
        contactSearchInput.focus();
      }
      if (contactSearchResults) contactSearchResults.innerHTML = '<div style="text-align:center; padding: 1rem; color: var(--text-muted);">Enter a username above to search.</div>';
    });
  }

  if (closeAddContactModal && addContactModal) {
    closeAddContactModal.addEventListener('click', () => hideElement(addContactModal));
  }

  
  const viewRequestsBannerBtn = document.getElementById('viewRequestsBannerBtn');
  if (viewRequestsBannerBtn && pendingRequestsModal) {
    viewRequestsBannerBtn.addEventListener('click', () => {
      showElement(pendingRequestsModal);
      renderPendingRequests();
    });
  }

  if (pendingRequestsBtn && pendingRequestsModal) {
    pendingRequestsBtn.addEventListener('click', () => {
      showElement(pendingRequestsModal);
      renderPendingRequests();
    });
  }

  if (closePendingRequestsModal && pendingRequestsModal) {
    closePendingRequestsModal.addEventListener('click', () => hideElement(pendingRequestsModal));
  }

  
  // Sidebar Tab Switching (Messages vs Requests)
  const tabDirectMessages = document.getElementById('tabDirectMessages');
  const tabIncomingRequests = document.getElementById('tabIncomingRequests');
  const sidebarMessagesContent = document.getElementById('sidebarMessagesContent');
  const sidebarRequestsContent = document.getElementById('sidebarRequestsContent');
  const sidebarRequestsList = document.getElementById('sidebarRequestsList');
  const sidebarRequestsBadge = document.getElementById('sidebarRequestsBadge');

  if (tabDirectMessages && tabIncomingRequests) {
    tabDirectMessages.addEventListener('click', () => {
      tabDirectMessages.classList.add('active');
      tabIncomingRequests.classList.remove('active');
      if (sidebarMessagesContent) {
        sidebarMessagesContent.style.display = 'block';
        sidebarMessagesContent.classList.remove('hidden');
      }
      if (sidebarRequestsContent) {
        sidebarRequestsContent.style.display = 'none';
        sidebarRequestsContent.classList.add('hidden');
      }
    });

    tabIncomingRequests.addEventListener('click', () => {
      tabIncomingRequests.classList.add('active');
      tabDirectMessages.classList.remove('active');
      if (sidebarRequestsContent) {
        sidebarRequestsContent.style.display = 'block';
        sidebarRequestsContent.classList.remove('hidden');
      }
      if (sidebarMessagesContent) {
        sidebarMessagesContent.style.display = 'none';
        sidebarMessagesContent.classList.add('hidden');
      }
      renderSidebarRequestsList();
    });
  }

  function renderSidebarRequestsList() {
    if (!sidebarRequestsList) return;
    if (incomingContactRequests.length === 0) {
      sidebarRequestsList.innerHTML = '<div style="text-align:center; padding: 1.5rem 10px; color: var(--text-muted); font-size: 0.8rem;">No pending chat requests.</div>';
      return;
    }

    sidebarRequestsList.innerHTML = incomingContactRequests.map(req => `
      <div class="sidebar-request-card">
        <div class="sidebar-request-user">
          <div class="avatar">${renderAvatarHTML(req.avatar, req.username, "", `openAvatarLightboxById(${req.id})`)}</div>
          <div>
            <div style="font-weight: 700; font-size: 0.85rem; color: var(--text-main);">@${escapeHtml(req.username)}</div>
            <div style="font-size: 0.72rem; color: var(--text-muted);">${escapeHtml(req.bio || 'Wants to chat')}</div>
          </div>
        </div>
        <div class="sidebar-request-actions">
          <button type="button" class="unban-btn" onclick="acceptContactRequest(${req.id}, '${escapeHtml(req.username)}')">Accept</button>
          <button type="button" class="ban-btn" onclick="declineContactRequest(${req.id})">Decline</button>
        </div>
      </div>
    `).join('');
  }

  async function fetchUserContacts() {
    try {
      const res = await fetch('/api/contacts', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        acceptedContacts = data.accepted_contacts || [];
        incomingContactRequests = data.incoming_requests || [];
        outgoingContactRequests = data.outgoing_requests || [];

        const incomingCount = incomingContactRequests.length;
        updateRequestsBadgeUI();

        renderSidebarRequestsList();
        updateOnlineUsers();

        // If search modal is open, re-render results live
        if (typeof window.triggerRenderSearchResults === 'function') {
          window.triggerRenderSearchResults();
        }
      }
    } catch (e) {
      console.error('Fetch contacts error:', e);
    }
  }

  function renderPendingRequests() {
    if (!pendingRequestsList) return;
    if (incomingContactRequests.length === 0) {
      pendingRequestsList.innerHTML = '<div style="text-align:center; padding: 1.5rem; color: var(--text-muted);">No incoming requests right now.</div>';
      return;
    }

    pendingRequestsList.innerHTML = incomingContactRequests.map(req => `
      <div class="pending-request-card">
        <div class="pending-request-user">
          <div class="avatar">${renderAvatarHTML(req.avatar, req.username, "", `openAvatarLightboxById(${req.id})`)}</div>
          <div>
            <div style="font-weight: 700; font-size: 0.95rem; color: var(--text-main);">@${escapeHtml(req.username)}</div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHtml(req.bio || 'Wants to message with you')}</div>
          </div>
        </div>
        <div class="pending-request-actions">
          <button type="button" class="btn btn-primary btn-sm" onclick="acceptContactRequest(${req.id}, '${escapeHtml(req.username)}')">Accept</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="declineContactRequest(${req.id})">Decline</button>
        </div>
      </div>
    `).join('');
  }

  window.acceptContactRequest = async (requesterId, username) => {
    try {
      const res = await fetch('/api/contacts/accept', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ requester_id: requesterId })
      });
      if (res.ok) {
        showAlert(`Connected with @${username}!`, 'success');
        if (pendingRequestsModal) hideElement(pendingRequestsModal);
        fetchUserContacts();
      } else {
        const err = await res.json();
        showAlert(err.error || 'Failed to accept request', 'error');
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

  window.declineContactRequest = async (requesterId) => {
    try {
      const res = await fetch('/api/contacts/decline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ requester_id: requesterId })
      });
      if (res.ok) {
        showAlert('Request declined.', 'info');
        incomingContactRequests = incomingContactRequests.filter(r => Number(r.id) !== Number(requesterId));
        updateRequestsBadgeUI();
        renderPendingRequests();
        renderSidebarRequestsList();
        if (pendingRequestsBtn && requestsCountText) {
          if (incomingContactRequests.length > 0) {
            requestsCountText.textContent = `Requests (${incomingContactRequests.length})`;
          } else {
            pendingRequestsBtn.style.display = 'none';
            if (pendingRequestsModal) hideElement(pendingRequestsModal);
          }
        }
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

  // Hoisted Contact Search Renderer (Zero-Refresh State Toggle)
  const renderContactSearchResults = () => {
    if (!contactSearchInput || !contactSearchResults) return;
    const q = (contactSearchInput.value || '').trim().toLowerCase();
    if (!q) {
      contactSearchResults.innerHTML = '<div style="text-align:center; padding: 1.5rem; color: var(--text-muted);">Type a username above to search.</div>';
      return;
    }

    const results = allRegisteredUsers.filter(u => {
      if (currentUser && Number(u.id) === Number(currentUser.id)) return false;
      return (u.username && u.username.toLowerCase().includes(q)) || (u.email && u.email.toLowerCase().includes(q));
    });

    if (results.length === 0) {
      contactSearchResults.innerHTML = '<div style="text-align:center; padding: 1.5rem; color: var(--text-muted);">No users found matching that username.</div>';
      return;
    }

    contactSearchResults.innerHTML = results.map(u => {
      const isContact = acceptedContacts.some(c => Number(c.id) === Number(u.id));
      const isOutgoing = outgoingContactRequests.some(r => Number(r.id) === Number(u.id));
      const isIncoming = incomingContactRequests.some(r => Number(r.id) === Number(u.id));

      let actionBtn = '';
      if (isContact) {
        actionBtn = `
          <div style="display: flex; gap: 6px;">
            <button type="button" class="btn btn-primary" style="padding: 5px 12px; font-size: 0.78rem;" onclick="startChatWithContact(${u.id}, '${escapeHtml(u.username)}')">Chat</button>
            <button type="button" class="btn-danger-outline" style="padding: 5px 10px; font-size: 0.78rem; border-radius: 8px; cursor: pointer;" onclick="removeContactPermanently(${u.id}, '${escapeHtml(u.username)}')">Remove</button>
          </div>
        `;
      } else if (isOutgoing) {
        actionBtn = `<button type="button" class="btn-danger-outline" style="padding: 5px 12px; font-size: 0.78rem; border-radius: 8px; cursor: pointer;" onclick="cancelContactRequest(${u.id}, '${escapeHtml(u.username)}')">Cancel Request</button>`;
      } else if (isIncoming) {
        actionBtn = `<button type="button" class="unban-btn" onclick="acceptContactRequest(${u.id}, '${escapeHtml(u.username)}')">Accept Request</button>`;
      } else {
        actionBtn = `<button type="button" class="btn btn-primary" style="padding: 5px 12px; font-size: 0.78rem;" onclick="sendContactRequest(${u.id}, '${escapeHtml(u.username)}')">Send Request</button>`;
      }

      return `
        <div class="contact-item-row">
          <div class="contact-user-info">
            <div class="avatar">${renderAvatarHTML(u.avatar, u.username, "", `openAvatarLightboxById(${u.id})`)}</div>
            <div>
              <div style="font-weight: 700; font-size: 0.9rem;">@${escapeHtml(u.username)}</div>
              <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(u.bio || 'SChat User')}</div>
            </div>
          </div>
          <div>
            ${actionBtn}
          </div>
        </div>
      `;
    }).join('');
  };
  window.triggerRenderSearchResults = renderContactSearchResults;

  if (contactSearchBtn && contactSearchInput) {
    contactSearchInput.addEventListener('input', renderContactSearchResults);
    contactSearchBtn.addEventListener('click', renderContactSearchResults);
    contactSearchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') renderContactSearchResults(); });
  }

  window.sendContactRequest = async (targetId, username) => {
    try {
      const res = await fetch('/api/contacts/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ target_id: targetId })
      });
      const data = await res.json();
      if (res.ok) {
        showAlert(data.message || `Chat request sent to @${username}!`, 'success');
        // Update local outgoing list immediately
        if (!outgoingContactRequests.some(r => Number(r.id) === Number(targetId))) {
          outgoingContactRequests.push({ id: targetId, username });
        }
        renderContactSearchResults();
        fetchUserContacts();
      } else {
        showAlert(data.error || 'Failed to send request', 'error');
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

  window.cancelContactRequest = async (targetId, username) => {
    try {
      const res = await fetch('/api/contacts/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ target_id: targetId })
      });
      if (res.ok) {
        showAlert(`Request to @${username} cancelled.`, 'info');
        outgoingContactRequests = outgoingContactRequests.filter(r => Number(r.id) !== Number(targetId));
        renderContactSearchResults();
        fetchUserContacts();
      } else {
        const err = await res.json();
        showAlert(err.error || 'Failed to cancel request', 'error');
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

  window.startChatWithContact = (targetId, username) => {
    if (addContactModal) hideElement(addContactModal);
    const target = allRegisteredUsers.find(u => Number(u.id) === Number(targetId)) || { id: targetId, username };
    switchChatTab(target);
  };

  
  window.removeContactPermanently = async (targetId, username) => {
    if (!confirm(`Remove @${username} from your contacts and chat list?`)) return;
    try {
      const res = await fetch(`/api/contacts/${targetId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showAlert(`@${username} removed from contacts.`, 'info');
        if (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id && activeRecipient.id.toString() === targetId.toString()) {
          switchChatTab('empty');
        }
        acceptedContacts = acceptedContacts.filter(c => Number(c.id) !== Number(targetId));
        renderContactSearchResults();
        fetchUserContacts();
      } else {
        const err = await res.json();
        showAlert(err.error || 'Failed to remove contact', 'error');
      }
    } catch (e) {
      showAlert('Network error', 'error');
    }
  };

    if (headerRemoveContactBtn) {
    headerRemoveContactBtn.addEventListener('click', () => {
      if (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id) {
        removeContactPermanently(activeRecipient.id, activeRecipient.username);
      }
    });
  }

  if (ctxRemoveContactBtn) {
    ctxRemoveContactBtn.addEventListener('click', async () => {
      if (channelContextMenuTarget === 'global') return;
      const targetUser = allRegisteredUsers.find(u => u.id.toString() === channelContextMenuTarget.toString());
      const username = targetUser ? targetUser.username : 'user';

      if (!confirm(`Remove @${username} from your contacts and chat list?`)) return;

      try {
        const res = await fetch(`/api/contacts/${channelContextMenuTarget}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        if (res.ok) {
          showAlert(`@${username} removed from contacts.`, 'info');
          if (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id && activeRecipient.id.toString() === channelContextMenuTarget.toString()) {
            switchChatTab('empty');
          }
          fetchUserContacts();
        } else {
          const err = await res.json();
          showAlert(err.error || 'Failed to remove contact', 'error');
        }
      } catch (e) {
        showAlert('Network error', 'error');
      }
    });
  }

  // ================= VOICE MESSAGES =================
  const micBtn = document.getElementById('micBtn');

  const recordingUi = document.getElementById('recordingUi');
  const cancelRecordBtn = document.getElementById('cancelRecordBtn');
  const sendRecordBtn = document.getElementById('sendRecordBtn');
  const recordingTimer = document.getElementById('recordingTimer');

  let mediaRecorder;
  let audioChunks = [];
  let isRecording = false;
  let isCancelled = false;
  let recordingStartTime = 0;
  let timerInterval;
  let audioContext;
  let analyser;
  let animationFrameId;

  const updateTimer = () => {
    if (!recordingStartTime) return;
    const elapsedSeconds = Math.floor((Date.now() - recordingStartTime) / 1000);
    const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const secs = String(elapsedSeconds % 60).padStart(2, '0');
    if (recordingTimer) recordingTimer.textContent = `${mins}:${secs}`;
  };

  const drawWaveform = () => {
    if (!isRecording || !analyser) return;
    const canvas = document.getElementById('waveformCanvas');
    if (!canvas) return;
    
    const canvasCtx = canvas.getContext('2d');
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    analyser.getByteFrequencyData(dataArray);
    
    canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Calculate total actual width needed for bars
    // Using 16 bars for a clean look
    const numBars = 16;
    const barWidth = canvas.width / numBars; 
    let x = 0;
    
    for(let i = 0; i < numBars; i++) {
      // Scale frequency data to canvas height
      // dataArray values go from 0 to 255
      const value = dataArray[i * 2] || 0; 
      const percent = value / 255;
      const barHeight = Math.max(2, percent * canvas.height);
      
      canvasCtx.fillStyle = '#ff3b30';
      canvasCtx.beginPath();
      canvasCtx.roundRect(x, (canvas.height - barHeight) / 2, barWidth - 2, barHeight, 2);
      canvasCtx.fill();
      
      x += barWidth;
    }
    
    animationFrameId = requestAnimationFrame(drawWaveform);
  };



  const captureAttachment = () => {
    if (!activeRecipient?.id) {
      showAlert('Choose a direct conversation first.', 'error');
      return null;
    }
    const generation = sessionGeneration;
    const reply = activeReply;
    const target = {
      type: 'chat_message',
      recipient_id: activeRecipient.id,
      reply_to_id: reply?.id ?? null,
      reply_to_user: reply?.username ?? null,
      reply_to_text: reply?.text ?? null,
      timer_seconds: Number(timerSelect?.value || 0),
      is_blurred: isPrivacyBlurActive ? 1 : 0
    };
    return (content, file_hash) => {
      if (generation !== sessionGeneration || !authToken) return;
      queueSend({ ...target, content, file_hash });
      if (activeRecipient?.id === target.recipient_id) {
        if (reply === activeReply) setReplyState(null);
        scrollToBottom();
      }
    };
  };

  const startRecording = async () => {
    if (isRecording) return;
    const sendAttachment = captureAttachment();
    if (!sendAttachment) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Extreme Storage Optimization
      let options = {};
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 16000 };
      } else if (MediaRecorder.isTypeSupported('audio/mp4;codecs=mp4a')) {
        options = { mimeType: 'audio/mp4;codecs=mp4a', audioBitsPerSecond: 16000 };
      }

      mediaRecorder = new MediaRecorder(stream, options);
      audioChunks = [];
      isCancelled = false;

      // Audio Visualizer Setup
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioContext = new AudioContextClass();
        analyser = audioContext.createAnalyser();
        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);
        analyser.fftSize = 64; // Gives us 32 bins
      }

      mediaRecorder.ondataavailable = e => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        clearInterval(timerInterval);
        if (animationFrameId) cancelAnimationFrame(animationFrameId);
        if (audioContext && audioContext.state !== 'closed') {
          audioContext.close();
        }
        
        // Restore UI
        if (messageForm && recordingUi) {
          recordingUi.style.display = 'none';
          messageForm.style.display = 'flex';
        }
        
        const duration = Date.now() - recordingStartTime;
        recordingStartTime = 0;
        
        // Stop all tracks to release mic
        stream.getTracks().forEach(track => track.stop());

        // Cancel or Empty Check
        if (isCancelled) return;
        if (duration < 1000) {
          showAlert('Recording too short to send.', 'warning');
          return;
        }

        const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        
        showAlert('Uploading voice note...', 'info');
        const localAudioUrl = URL.createObjectURL(audioBlob);
        const tempId = `temp_upload_${Date.now()}`;
        const tempMsg = {
          id: tempId,
          user_id: currentUser.id,
          recipient_id: activeRecipient && activeRecipient !== 'empty' ? activeRecipient.id : null,
          username: currentUser.username,
          avatar: currentUser.avatar,
          content: `[AUDIO]${localAudioUrl}`,
          created_at: new Date().toISOString(),
          status: 'sending'
        };
        renderMessage(tempMsg);
        const optimisticCard = document.querySelector(`.message-card[data-msg-id="${tempId}"]`);
        if (optimisticCard) optimisticCard.classList.add('media-uploading');
        scrollToBottom();

        
        const fileUrl = await uploadToCloudinary(audioBlob);
        
        if (!fileUrl) {
          showAlert('Failed to upload voice note. Please try again.', 'error');
          if (typeof optimisticCard !== 'undefined' && optimisticCard) optimisticCard.remove();
          return;
        }

        
        if (optimisticCard) {
          optimisticCard.style.opacity = '0';
          setTimeout(() => optimisticCard.remove(), 250);
        }
        sendAttachment('[AUDIO]' + fileUrl);
        hideElement(typingBanner);
        playSound('send');
      };

      // Update UI
      if (messageForm && recordingUi) {
        messageForm.style.display = 'none';
        recordingUi.style.display = 'flex';
      }
      if (recordingTimer) recordingTimer.textContent = '00:00';
      
      mediaRecorder.start();
      isRecording = true;
      recordingStartTime = Date.now();
      timerInterval = setInterval(updateTimer, 1000);
      drawWaveform();
      
      if (navigator.vibrate) navigator.vibrate(50);
      
    } catch (err) {
      console.error('Microphone access denied or error:', err);
      showAlert('Microphone access denied. Please allow microphone permissions.', 'error');
    }
  };

  const stopRecording = (discard = false) => {
    if (!isRecording || !mediaRecorder) return;
    isCancelled = discard;
    mediaRecorder.stop();
    isRecording = false;
  };

  if (micBtn) {
    micBtn.addEventListener('click', (e) => {
      e.preventDefault();
      startRecording();
    });
  }

  if (cancelRecordBtn) {
    cancelRecordBtn.addEventListener('click', (e) => {
      e.preventDefault();
      stopRecording(true);
    });
  }

  if (sendRecordBtn) {
    sendRecordBtn.addEventListener('click', (e) => {
      e.preventDefault();
      stopRecording(false);
    });
  }


  // --- IMAGE UPLOAD & COMPRESSION ---
  const attachBtn = document.getElementById('attachBtn');
  const attachDropdown = document.getElementById('attachDropdown');
  const optImageUpload = document.getElementById('optImageUpload');
  const optDocUpload = document.getElementById('optDocUpload');
  const imageUploadInput = document.getElementById('imageUploadInput');
  const docUploadInput = document.getElementById('docUploadInput');
  
  if (attachBtn) {
    attachBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (attachDropdown) attachDropdown.classList.toggle('hidden');
    });
    
    document.addEventListener('click', (e) => {
      if (attachDropdown && !attachBtn.contains(e.target) && !attachDropdown.classList.contains('hidden')) {
        attachDropdown.classList.add('hidden');
      }
    });
    
    if (optImageUpload && imageUploadInput) {
      optImageUpload.addEventListener('click', () => {
        attachDropdown.classList.add('hidden');
        imageUploadInput.click();
      });
    }
    
    if (optDocUpload && docUploadInput) {
      optDocUpload.addEventListener('click', () => {
        attachDropdown.classList.add('hidden');
        docUploadInput.click();
      });
    }


    const preview = document.getElementById('attachmentPreview');
    const confirmAttachment = async (file, isImage) => {
      const recipient = activeRecipient;
      const image = document.getElementById('attachmentImage');
      document.getElementById('attachmentRecipient').textContent = 'To @' + recipient.username;
      document.getElementById('attachmentName').textContent = file.name;
      document.getElementById('attachmentSize').textContent = file.size >= 1048576
        ? (file.size / 1048576).toFixed(1) + ' MB' : Math.ceil(file.size / 1024) + ' KB';
      image.hidden = !isImage;
      const url = isImage ? URL.createObjectURL(file) : null;
      if (url) image.src = url;
      preview.returnValue = 'cancel';
      try {
        preview.showModal();
        await new Promise(resolve => preview.addEventListener('close', resolve, { once: true }));
        return preview.returnValue === 'send' && recipient === activeRecipient && !!authToken;
      } finally {
        if (url) URL.revokeObjectURL(url);
        image.removeAttribute('src');
        attachBtn.focus({ preventScroll: true });
      }
    };
    preview.addEventListener('keydown', event => event.stopPropagation());

    docUploadInput.addEventListener('change', async (e) => {
      const sendAttachment = captureAttachment();
      if (!sendAttachment) return;
      const file = e.target.files[0];
      if (!file) return;
      
      if (file.size > 10 * 1024 * 1024) {
        showAlert('Document exceeds 10MB limit. Please upload a smaller file.', 'error');
        docUploadInput.value = '';
        return;
      }
      
      docUploadInput.value = '';
      if (!await confirmAttachment(file, false)) return;
      attachBtn.classList.add('uploading-indicator');
      const tempId = `temp_upload_${Date.now()}`;
      const tempMsg = {
        id: tempId,
        user_id: currentUser.id,
        recipient_id: activeRecipient && activeRecipient !== 'empty' ? activeRecipient.id : null,
        username: currentUser.username,
        avatar: currentUser.avatar,
        content: `[FILE]${file.name}|#`,
        created_at: new Date().toISOString(),
        status: 'sending'
      };
      renderMessage(tempMsg);
      const optimisticCard = document.querySelector(`.message-card[data-msg-id="${tempId}"]`);
      if (optimisticCard) optimisticCard.classList.add('media-uploading');
      scrollToBottom();

      
      try {
        const fileHash = await generateFileHash(file);
        let fileUrl = null;
        if (fileHash) {
          const res = await fetch(`/api/media/check/${fileHash}`, { headers: { Authorization: `Bearer ${authToken}` } });
          if (res.ok) {
            const data = await res.json();
            fileUrl = data.url;
          }
        }
        
        if (!fileUrl) {
          fileUrl = await uploadToCloudinary(file, 'raw');
        }
        
        if (fileUrl) {
          sendAttachment('[FILE]' + file.name + '|' + fileUrl, fileHash);
        } else {
          showAlert('Failed to upload document', 'error');
        }
      } catch (err) {
        console.error('Document upload error:', err);
        showAlert('Error processing document', 'error');
      } finally {
        attachBtn.classList.remove('uploading-indicator');
        docUploadInput.value = '';
        if (typeof optimisticCard !== 'undefined' && optimisticCard) optimisticCard.remove();
      }
    });

    imageUploadInput.addEventListener('change', async (e) => {
      const sendAttachment = captureAttachment();
      if (!sendAttachment) return;
      const file = e.target.files[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showAlert('Please select a valid image file.', 'error');
        return;
      }
      
      imageUploadInput.value = '';
      if (!await confirmAttachment(file, true)) return;
      attachBtn.classList.add('uploading-indicator');
      const fileUrlLocal = URL.createObjectURL(file);
      const tempId = `temp_upload_${Date.now()}`;
      const tempMsg = {
        id: tempId,
        user_id: currentUser.id,
        recipient_id: activeRecipient && activeRecipient !== 'empty' ? activeRecipient.id : null,
        username: currentUser.username,
        avatar: currentUser.avatar,
        content: `[IMAGE]${fileUrlLocal}`,
        created_at: new Date().toISOString(),
        status: 'sending'
      };
      renderMessage(tempMsg);
      const optimisticCard = document.querySelector(`.message-card[data-msg-id="${tempId}"]`);
      if (optimisticCard) optimisticCard.classList.add('media-uploading');
      scrollToBottom();

      
      try {
        const fileHash = await generateFileHash(file);
        let fileUrl = null;
        if (fileHash) {
          const res = await fetch(`/api/media/check/${fileHash}`, { headers: { Authorization: `Bearer ${authToken}` } });
          if (res.ok) {
            const data = await res.json();
            fileUrl = data.url;
          }
        }

        if (!fileUrl) {
          const compressedBlob = await compressImage(file);
          fileUrl = await uploadToCloudinary(compressedBlob, 'image');
        }

        
          if (optimisticCard) {
            optimisticCard.style.opacity = '0';
            setTimeout(() => optimisticCard.remove(), 250);
          }
if (fileUrl) {
          sendAttachment('[IMAGE]' + fileUrl, fileHash);
        } else {
          showAlert('Failed to upload image', 'error');
        }
      } catch (err) {
        console.error('Image compression error:', err);
        showAlert('Error processing image', 'error');
      } finally {
        attachBtn.classList.remove('uploading-indicator');
        URL.revokeObjectURL(fileUrlLocal);
        imageUploadInput.value = '';
        if (typeof optimisticCard !== 'undefined' && optimisticCard) optimisticCard.remove();
      }
    });
  }

  const generateFileHash = async (file) => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      return hashHex;
    } catch (err) {
      console.error('Hashing error:', err);
      return null;
    }
  };

  const compressImage = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1280;
          const MAX_HEIGHT = 1280;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          canvas.toBlob((blob) => {
            if (blob) {
              resolve(blob);
            } else {
              canvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.8);
            }
          }, 'image/webp', 0.8);
        };
        img.onerror = (error) => reject(error);
        img.src = event.target.result;
      };
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(file);
    });
  };

  messageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const content = messageInput.value.trim();
    if (!content || activeRecipient === 'empty') return;

    const timerSeconds = timerSelect ? parseInt(timerSelect.value, 10) : 0;

    if (activeRecipient) {
      chattedUserIds.add(Number(activeRecipient.id));
      updateOnlineUsers();
    }

    const clientTempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const recipientIdVal = (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id) ? activeRecipient.id : null;

    if (typeof currentUser !== 'undefined' && currentUser) {
      renderMessage({
        id: clientTempId,
        client_temp_id: clientTempId,
        user_id: currentUser.id,
        recipient_id: recipientIdVal,
        username: currentUser.username,
        avatar: currentUser.avatar || '⚡',
        content,
        is_blurred: isPrivacyBlurActive ? 1 : 0,
        status: 'sending',
        reply_to_id: activeReply ? activeReply.id : null,
        reply_to_user: activeReply ? activeReply.username : null,
        reply_to_text: activeReply ? activeReply.text : null,
        created_at: new Date().toISOString()
      }, { animateEnter: true });
      scrollToBottom();
    }

    const payload = {
      type: 'chat_message',
      client_temp_id: clientTempId,
      recipient_id: recipientIdVal,
      content: content,
      is_blurred: isPrivacyBlurActive ? 1 : 0,
      timer_seconds: timerSeconds,
      reply_to_id: activeReply ? activeReply.id : null,
      reply_to_user: activeReply ? activeReply.username : null,
      reply_to_text: activeReply ? activeReply.text : null
    };

    queueSend(payload);

    messageInput.value = '';
    fitComposer();
    saveDraft();
    setReplyState(null);
hideElement(typingBanner);
    hideElement(emojiPicker);
    playSound('send');

    if (ws && ws.readyState === WebSocket.OPEN && isWSAuthenticated) {
      ws.send(JSON.stringify({
        type: 'typing',
        recipient_id: (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id) ? activeRecipient.id : null,
        isTyping: false
      }));
    }
  });

  messageInput.addEventListener('input', () => {
    if (!ws || ws.readyState !== WebSocket.OPEN || !isWSAuthenticated) return;

    if (!isSendingTyping) {
      isSendingTyping = true;
      ws.send(JSON.stringify({
        type: 'typing',
        recipient_id: (activeRecipient && activeRecipient !== 'empty' && activeRecipient.id) ? activeRecipient.id : null,
        isTyping: true
      }));
    }

    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      isSendingTyping = false;
      ws.send(JSON.stringify({
        type: 'typing',
        recipient_id: activeRecipient ? activeRecipient.id : null,
        isTyping: false
      }));
    }, 2000);
  });

  const handleTypingEvent = (data) => {
    // If we're in the global chat, show anyone's typing.
    // If we're in a 1-on-1, only show if it's from the person we're chatting with.
    let isRelevantTyping = false;
    
    if (activeRecipient && activeRecipient !== 'empty') {
      isRelevantTyping = (Number(data.user_id) === Number(activeRecipient.id));
    } else if (!activeRecipient) {
      // Global chat
      isRelevantTyping = (!data.recipient_id && Number(data.user_id) !== Number(currentUser.id));
    }

    if (!isRelevantTyping) return;

    if (data.isTyping) {
      typingText.textContent = `${data.username} is typing...`;
      showElement(typingBanner);
    } else {
      hideElement(typingBanner);
    }
  };

  // ==========================================
  // FULL UNICODE EMOJI PICKER CONTROLLER
  // ==========================================
  if (emojiBtn && emojiPicker) {
    emojiBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (attachDropdown) hideElement(attachDropdown);
      
      if (emojiPicker.classList.contains('hidden')) {
        emojiPicker.classList.remove('hidden');
        emojiPicker.style.display = 'block';
      } else {
        emojiPicker.classList.add('hidden');
      }
    });

    // Handle full unicode emoji selection from <emoji-picker>
    const pickerComponent = emojiPicker.querySelector('emoji-picker') || emojiPicker;
    pickerComponent.addEventListener('emoji-click', (event) => {
      const emoji = event.detail?.unicode || (typeof event.detail === 'string' ? event.detail : '');
      if (emoji && messageInput) {
        const start = messageInput.selectionStart ?? messageInput.value.length;
        const end = messageInput.selectionEnd ?? messageInput.value.length;
        const text = messageInput.value;
        messageInput.value = text.substring(0, start) + emoji + text.substring(end);
        messageInput.selectionStart = messageInput.selectionEnd = start + emoji.length;
        messageInput.focus();
        messageInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });

    // Outside Click & Escape Key Dismissal
    document.addEventListener('click', (e) => {
      if (emojiPicker && !emojiPicker.contains(e.target) && e.target !== emojiBtn && !emojiBtn.contains(e.target)) {
        emojiPicker.classList.add('hidden');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && emojiPicker && !emojiPicker.classList.contains('hidden')) {
        emojiPicker.classList.add('hidden');
      }
    });
  }

  filterInput.addEventListener('input', (e) => {
    updateOnlineUsers();
    const term = e.target.value.toLowerCase();
    document.querySelectorAll('.message-card').forEach(card => {
      const text = card.textContent.toLowerCase();
      card.style.display = text.includes(term) ? 'flex' : 'none';
    });
  });

  
  // Register background session heartbeat for multi-device monitoring
  if (authToken) {
    fetch('/api/sessions/heartbeat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${authToken}` }
    }).catch(() => {});
  }

  
  // ==========================================
  // LIGHTBOX & PROFILE AVATAR UPLOAD CONTROLLERS
  // ==========================================
  const avatarLightboxModal = document.getElementById('avatarLightboxModal');
  const closeAvatarLightboxBtn = document.getElementById('closeAvatarLightboxBtn');
  const closeAvatarLightboxBackdrop = document.getElementById('closeAvatarLightboxBackdrop');
  const lightboxAvatarShield = document.getElementById('lightboxAvatarShield');
  const lightboxWatermark = document.getElementById('lightboxWatermark');
  const lightboxUsername = document.getElementById('lightboxUsername');
  const lightboxBio = document.getElementById('lightboxBio');
  const lightboxActions = document.getElementById('lightboxActions');

  window.openAvatarLightbox = (userOrAvatar, username = '', bio = '', originEl = null) => {
    let sourceEl = originEl;
    if (!sourceEl && typeof window.event === 'object' && window.event && window.event.target) {
      sourceEl = window.event.target.closest('.avatar-shield, .msg-avatar, #myAvatar, #roomAvatar, .u-avatar-wrapper') || window.event.target;
    }
    let avatarUrl = '';
    let uname = '';
    let userBio = '';
    let isSelf = false;

    if (typeof userOrAvatar === 'object' && userOrAvatar !== null) {
      avatarUrl = userOrAvatar.avatar || '👤';
      uname = userOrAvatar.username || 'User';
      userBio = userOrAvatar.bio || 'Hey there! I am using SChat.';
      isSelf = currentUser && Number(userOrAvatar.id) === Number(currentUser.id);
    } else {
      avatarUrl = userOrAvatar || '👤';
      uname = username || 'User';
      userBio = bio || 'Hey there! I am using SChat.';
      isSelf = currentUser && (uname === currentUser.username);
    }

    if (!avatarLightboxModal) return;

    // Close any other open modals to prevent layering clash
    if (profileModal) hideElement(profileModal);
    if (aboutModal) hideElement(aboutModal);
    if (sessionsModal) hideElement(sessionsModal);

    const isImg = isImageAvatar(avatarUrl);
    if (isImg) {
      lightboxAvatarShield.style.backgroundImage = `url('${avatarUrl}')`;
      lightboxAvatarShield.innerHTML = '';
    } else {
      lightboxAvatarShield.style.backgroundImage = 'none';
      lightboxAvatarShield.innerHTML = `<span style="font-size: 6rem; display: flex; align-items: center; justify-content: center; height: 100%;">${avatarUrl}</span>`;
    }

    if (lightboxUsername) lightboxUsername.textContent = `@${uname}`;
    if (lightboxBio) lightboxBio.textContent = userBio || 'Hey there! I am using SChat.';

    if (lightboxActions) {
      if (isSelf) {
        lightboxActions.innerHTML = `
          <button type="button" class="cinematic-pill-btn primary" onclick="window.hideAvatarLightbox(); window.openProfileModal();">
            🎨 Change Avatar
          </button>
        `;
      } else {
        lightboxActions.innerHTML = `
          <button type="button" class="cinematic-pill-btn primary" onclick="window.hideAvatarLightbox();">
            ✕ Close Preview
          </button>
        `;
      }
    }

    showElement(avatarLightboxModal);
    const avatarWrap = avatarLightboxModal.querySelector('.cinematic-avatar-wrapper');
    if (sourceEl && avatarWrap && window.MotionFX) {
      requestAnimationFrame(() => MotionFX.flipFrom(sourceEl, avatarWrap, { duration: 340 }));
    }
  };

  window.openAvatarLightboxById = (userId) => {
    const numId = Number(userId);
    const target = (currentUser && Number(currentUser.id) === numId) ? currentUser
      : (allRegisteredUsers.find(u => Number(u.id) === numId)
      || acceptedContacts.find(u => Number(u.id) === numId)
      || incomingContactRequests.find(u => Number(u.id) === numId)
      || outgoingContactRequests.find(u => Number(u.id) === numId)
      || { id: numId, username: 'User', avatar: '👤' });
    
    window.openAvatarLightbox(target);
  };

  window.hideAvatarLightbox = () => {
    if (avatarLightboxModal) hideElement(avatarLightboxModal);
  };

  if (closeAvatarLightboxBtn) closeAvatarLightboxBtn.addEventListener('click', window.hideAvatarLightbox);
  if (closeAvatarLightboxBackdrop) closeAvatarLightboxBackdrop.addEventListener('click', window.hideAvatarLightbox);



  // Preset Avatars Gallery Selection (Staging only - previews without auto-saving)
  const presetAvatarsGrid = document.getElementById('presetAvatarsGrid');
  if (presetAvatarsGrid) {
    presetAvatarsGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.preset-avatar-card');
      if (!card) return;
      
      const avatarUrl = card.dataset.avatarUrl;
      if (!avatarUrl) return;

      stagedAvatar = avatarUrl;

      // Update UI active card
      presetAvatarsGrid.querySelectorAll('.preset-avatar-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');

      // Instant live staging preview in Hero Card
      const profileAvatarPreview = document.getElementById('profileAvatarPreview');
      if (profileAvatarPreview) {
        profileAvatarPreview.innerHTML = renderAvatarHTML(stagedAvatar, currentUser?.username || 'User', 'no-hover');
      }
    });
  }

  // ==========================================
  // INTERACTIVE CIRCULAR AVATAR CROPPER ENGINE
  // ==========================================
  const avatarCropperModal = document.getElementById('avatarCropperModal');
  const cropperCanvas = document.getElementById('cropperCanvas');
  const cropperViewport = document.getElementById('cropperViewport');
  const cropperZoomSlider = document.getElementById('cropperZoomSlider');
  const cancelCropBtn = document.getElementById('cancelCropBtn');
  const closeCropperBtn = document.getElementById('closeCropperBtn');
  const applyCropBtn = document.getElementById('applyCropBtn');
  const profileAvatarInput = document.getElementById('profileAvatarInput');
  const profileAvatarUploadBtn = document.getElementById('profileAvatarUploadBtn');

  let cropperImg = null;
  let cropperScale = 1;
  let cropperOffsetX = 0;
  let cropperOffsetY = 0;
  let isDraggingCrop = false;
  let cropDragStartX = 0;
  let cropDragStartY = 0;

  function renderCropper() {
    if (!cropperCanvas || !cropperImg) return;
    const ctx = cropperCanvas.getContext('2d');
    const width = cropperCanvas.width;
    const height = cropperCanvas.height;

    ctx.clearRect(0, 0, width, height);
    ctx.save();

    // Base dimensions fitting canvas
    const imgAspect = cropperImg.width / cropperImg.height;
    let drawW, drawH;
    if (imgAspect > 1) {
      drawH = height * cropperScale;
      drawW = drawH * imgAspect;
    } else {
      drawW = width * cropperScale;
      drawH = drawW / imgAspect;
    }

    const drawX = (width - drawW) / 2 + cropperOffsetX;
    const drawY = (height - drawH) / 2 + cropperOffsetY;

    ctx.drawImage(cropperImg, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  function openCropperWithImage(imgSrc) {
    cropperImg = new Image();
    cropperImg.onload = () => {
      cropperScale = 1;
      cropperOffsetX = 0;
      cropperOffsetY = 0;
      if (cropperZoomSlider) cropperZoomSlider.value = '1';
      renderCropper();
      if (avatarCropperModal) {
        avatarCropperModal.style.display = 'flex';
        avatarCropperModal.classList.remove('hidden');
      }
    };
    cropperImg.src = imgSrc;
  }

  function closeCropper() {
    if (avatarCropperModal) {
      avatarCropperModal.style.display = 'none';
      avatarCropperModal.classList.add('hidden');
    }
    if (profileAvatarInput) profileAvatarInput.value = '';
  }

  if (cancelCropBtn) cancelCropBtn.addEventListener('click', closeCropper);
  if (closeCropperBtn) closeCropperBtn.addEventListener('click', closeCropper);

  // Zoom Slider Event
  if (cropperZoomSlider) {
    cropperZoomSlider.addEventListener('input', (e) => {
      cropperScale = parseFloat(e.target.value);
      renderCropper();
    });
  }

  // Mouse & Touch Pan Dragging
  if (cropperViewport) {
    const handleDragStart = (x, y) => {
      isDraggingCrop = true;
      cropDragStartX = x - cropperOffsetX;
      cropDragStartY = y - cropperOffsetY;
    };

    const handleDragMove = (x, y) => {
      if (!isDraggingCrop) return;
      cropperOffsetX = x - cropDragStartX;
      cropperOffsetY = y - cropDragStartY;
      renderCropper();
    };

    const handleDragEnd = () => {
      isDraggingCrop = false;
    };

    // Mouse Events
    cropperViewport.addEventListener('mousedown', (e) => handleDragStart(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => handleDragMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', handleDragEnd);

    // Touch Events for Mobile
    cropperViewport.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        handleDragStart(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (isDraggingCrop && e.touches.length === 1) {
        handleDragMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener('touchend', handleDragEnd);
  }

  // Dual-Context Cropper: Tracks whether cropper was opened from Lightbox or Profile Settings
  let cropperSourceContext = 'profile'; // 'profile' or 'lightbox'

  window.triggerLightboxPhotoUpload = () => {
    cropperSourceContext = 'lightbox';
    if (profileAvatarInput) profileAvatarInput.click();
  };

  // Apply Crop & Save/Staging Engine
  if (applyCropBtn) {
    applyCropBtn.addEventListener('click', async () => {
      if (!cropperCanvas || !cropperImg) return;

      // Render circular 256x256 crop
      const cropOutputCanvas = document.createElement('canvas');
      const TARGET_SIZE = 256;
      cropOutputCanvas.width = TARGET_SIZE;
      cropOutputCanvas.height = TARGET_SIZE;
      const outCtx = cropOutputCanvas.getContext('2d');

      // Clip circle
      outCtx.save();
      outCtx.beginPath();
      outCtx.arc(TARGET_SIZE / 2, TARGET_SIZE / 2, TARGET_SIZE / 2, 0, Math.PI * 2);
      outCtx.clip();

      // Render scaled and offset image
      const srcCanvasW = cropperCanvas.width;
      const srcCanvasH = cropperCanvas.height;
      const imgAspect = cropperImg.width / cropperImg.height;
      let drawW, drawH;
      if (imgAspect > 1) {
        drawH = srcCanvasH * cropperScale;
        drawW = drawH * imgAspect;
      } else {
        drawW = srcCanvasW * cropperScale;
        drawH = drawW / imgAspect;
      }

      const drawX = (srcCanvasW - drawW) / 2 + cropperOffsetX;
      const drawY = (srcCanvasH - drawH) / 2 + cropperOffsetY;

      // Scale to target output size
      const scaleFactor = TARGET_SIZE / srcCanvasW;
      outCtx.drawImage(cropperImg, drawX * scaleFactor, drawY * scaleFactor, drawW * scaleFactor, drawH * scaleFactor);
      outCtx.restore();

      const croppedDataUrl = cropOutputCanvas.toDataURL('image/webp', 0.88);

      // Unify staged state and live DOM updates immediately
      stagedAvatar = croppedDataUrl;
      if (currentUser) {
        currentUser.avatar = croppedDataUrl;
        localStorage.setItem('schat_user', JSON.stringify(currentUser));
      }

      const profileAvatarPreview = document.getElementById('profileAvatarPreview');
      if (profileAvatarPreview) {
        profileAvatarPreview.innerHTML = renderAvatarHTML(croppedDataUrl, currentUser?.username || 'User', 'no-hover');
      }

      const myAvatar = document.getElementById('myAvatar');
      if (myAvatar) {
        myAvatar.innerHTML = renderAvatarHTML(croppedDataUrl, currentUser?.username || 'User', 'no-hover');
      }

      const lightboxAvatarShield = document.getElementById('lightboxAvatarShield');
      if (lightboxAvatarShield) {
        lightboxAvatarShield.style.backgroundImage = `url('${croppedDataUrl}')`;
        lightboxAvatarShield.innerHTML = '';
      }

      if (presetAvatarsGrid) {
        presetAvatarsGrid.querySelectorAll('.preset-avatar-card').forEach(c => c.classList.remove('active'));
      }

      closeCropper();

      // Direct Save to Backend Database in background
      try {
        fetch('/api/profile/avatar', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ avatar: croppedDataUrl })
        }).then(res => {
          if (res.ok && ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'profile_update', avatar: croppedDataUrl }));
          }
        }).catch(err => {
          console.error('Avatar background save error:', err);
        });
      } catch (err) {
        console.error('Avatar save error:', err);
      }
    });
  }

  // Profile Avatar Upload Handler (Triggers interactive cropper)
  if (profileAvatarUploadBtn && profileAvatarInput) {
    profileAvatarUploadBtn.addEventListener('click', () => {
      cropperSourceContext = 'profile';
      profileAvatarInput.click();
    });

    profileAvatarInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        openCropperWithImage(event.target.result);
      };
      reader.readAsDataURL(file);
    });
  }




  try {
    if (sessionStorage.getItem('logoutWarning')) {
      sessionStorage.removeItem('logoutWarning');
      showAlert('Signed out locally. Revoke this device in Settings when online.', 'error');
    }
    if (authToken && currentUser) {
      initializeChatSession();
    } else {
      if (authView) {
        authView.classList.remove('hidden');
        if (window.MotionFX) MotionFX.enter(authView, { y: 18 });
      }
    }
  } catch (err) {
    console.error('Initialization error in startSChat:', err);
    if (authView) authView.classList.remove('hidden');
  } finally {
    dismissSplashScreen();
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startSChat);
} else {
  startSChat();
}

async function subscribeToPushNotifications() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return;
    }

    const registration = await navigator.serviceWorker.register('/sw.js');
    let existingSub = await registration.pushManager.getSubscription();
    
    // Force refresh subscription once to ensure it matches the new VAPID keys
    if (existingSub && !localStorage.getItem('push_key_v4')) {
      await existingSub.unsubscribe();
      existingSub = null;
      localStorage.setItem('push_key_v4', 'true');
    }

    if (existingSub) {
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('schat_token')}`
        },
        body: JSON.stringify(existingSub)
      }).catch(() => {});
      return; // Already subscribed
    }

    let PUBLIC_VAPID_KEY = null;
    try {
      const pkRes = await fetch('/api/push/vapid-public-key');
      if (pkRes.ok) {
        const pkData = await pkRes.json();
        if (pkData.publicKey) PUBLIC_VAPID_KEY = pkData.publicKey;
      }
    } catch (e) {}

    if (!PUBLIC_VAPID_KEY) {
      return;
    }
    
    // Convert base64 url safe string to Uint8Array
    const padding = '='.repeat((4 - PUBLIC_VAPID_KEY.length % 4) % 4);
    const base64 = (PUBLIC_VAPID_KEY + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const applicationServerKey = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      applicationServerKey[i] = rawData.charCodeAt(i);
    }

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey
    });

    const subJson = subscription.toJSON();
    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('schat_token')}`
      },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: {
          p256dh: subJson.keys?.p256dh,
          auth: subJson.keys?.auth
        }
      })
    }).catch(() => {});
  } catch (err) {
    console.debug('Push notification registration bypassed:', err.message);
  }
}


// --- Lightbox Logic ---
window.openLightbox = (url, originEl = null) => {
  const lightbox = document.getElementById('imageLightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxDownloadBtn = document.getElementById('lightboxDownloadBtn');
  
  if (!lightbox || !lightboxImg) return;
  
  lightboxImg.src = url;
  lightbox.classList.remove('hidden');
  if (originEl && window.MotionFX) {
    requestAnimationFrame(() => MotionFX.flipFrom(originEl, lightboxImg, { duration: 340 }));
  }
  
  lightboxDownloadBtn.onclick = () => {
    let dlUrl = url;
    if (dlUrl.includes('cloudinary.com')) {
      const parts = dlUrl.split('/upload/');
      if (parts.length === 2) {
        dlUrl = parts[0] + '/upload/fl_attachment/' + parts[1];
      }
    }
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = "SChat_Image_" + Date.now() + ".webp";
    
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };
};

// Bind Lightbox globally
const lightbox = document.getElementById('imageLightbox');
const lightboxCloseBtn = document.getElementById('lightboxCloseBtn');

if (lightbox && lightboxCloseBtn) {
  lightboxCloseBtn.addEventListener('click', () => {
    lightbox.classList.add('hidden');
    setTimeout(() => { document.getElementById('lightboxImg').src = ''; }, 300);
  });
  
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) {
      lightbox.classList.add('hidden');
      setTimeout(() => { document.getElementById('lightboxImg').src = ''; }, 300);
    }
  });
}


// ==========================================
// SPATIAL UI & PHYSICS INTERACTION ENGINE
// ==========================================

const initSpatialPhysics = () => {
  // 1. Magnetic Hover Effects
  const magneticElements = document.querySelectorAll('[data-magnetic]');
  magneticElements.forEach(el => {
    el.addEventListener('mousemove', (e) => {
      const rect = el.getBoundingClientRect();
      const h = rect.width / 2;
      const v = rect.height / 2;
      const x = e.clientX - rect.left - h;
      const y = e.clientY - rect.top - v;
      
      // Pull strength factor = 0.25
      el.style.transform = `translate(${x * 0.25}px, ${y * 0.25}px) scale(1.02)`;
    });
    
    el.addEventListener('mouseleave', () => {
      // Spring bounce back to origin
      el.style.transform = `translate(0px, 0px) scale(1)`;
    });
    
    // Tactile press state
    el.addEventListener('mousedown', () => {
      el.style.transform = `translate(0px, 0px) scale(0.92)`;
    });
    el.addEventListener('mouseup', () => {
      el.style.transform = `translate(0px, 0px) scale(1.02)`;
    });
  });

  // 2. 3D Parallax Tilt Effects
  const tiltElements = document.querySelectorAll('[data-tilt]');
  tiltElements.forEach(el => {
    el.addEventListener('mousemove', (e) => {
      // Don't tilt if interacting with inner magnetic buttons
      if (e.target.closest('[data-magnetic]')) return; 
      
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      
      // Max tilt of 6 degrees for elegance
      const tiltX = y * -6; 
      const tiltY = x * 6;
      
      el.style.transform = `perspective(1200px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale3d(1.01, 1.01, 1.01)`;
    });

    el.addEventListener('mouseleave', () => {
      el.style.transform = `perspective(1200px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`;
    });
  });
};

// Initialize physics engine on load
window.addEventListener('DOMContentLoaded', initSpatialPhysics);



