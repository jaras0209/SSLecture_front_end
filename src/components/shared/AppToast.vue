<template>
  <!-- Toast Notifications -->
  <Teleport to="body">
    <div class="toast-container" aria-live="polite">
      <TransitionGroup name="toast">
        <div v-for="t in toasts" :key="t.id" :class="['toast-item', `toast-${t.type}`]">
          {{ t.text }}
        </div>
      </TransitionGroup>
    </div>

    <!-- Confirm Dialog -->
    <div v-if="confirmState.visible" class="confirm-overlay" @click.self="resolve(false)">
      <div
        v-dialog="() => resolve(false)"
        class="confirm-dialog glass-panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-message"
      >
        <p id="confirm-message" class="confirm-message">{{ confirmState.message }}</p>
        <div class="confirm-actions">
          <button class="btn btn-outline btn-sm" @click="resolve(false)">
            {{ $t('common.cancel') }}
          </button>
          <button
            :class="['btn btn-sm', confirmState.danger ? 'btn-danger' : 'btn-primary']"
            @click="resolve(true)"
          >
            {{ $t('common.confirm') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { vDialog } from '@/directives/dialog'
import { useToastProvider, resolveConfirm } from '@/composables/useToast'

const { toasts, confirmState } = useToastProvider()

function resolve(ok: boolean) {
  resolveConfirm(ok)
}
</script>

<style scoped>
/* ── Toast Container ────────────────────────────────── */
.toast-container {
  position: fixed;
  bottom: 1.5rem;
  right: 1.5rem;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  pointer-events: none;
}

.toast-item {
  padding: 0.75rem 1.25rem;
  border-radius: var(--radius-md, 0.75rem);
  font-size: 0.9rem;
  font-weight: 600;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  pointer-events: auto;
  max-width: 360px;
  color: white;
}

.toast-success {
  background: #15803d;
}
.toast-warning {
  background: #b45309;
}
.toast-error {
  background: #b91c1c;
}
.toast-info {
  background: #4f46e5;
}

/* TransitionGroup animation */
.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(40px);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(40px);
}

/*
 * Phones: at the bottom right a toast covered the course cards and buttons being tapped. Show it
 * small, across the top (over the page header) instead, and slide it down from there.
 */
@media (max-width: 640px) {
  .toast-container {
    top: calc(env(safe-area-inset-top, 0px) + 0.5rem);
    bottom: auto;
    left: 0.75rem;
    right: 0.75rem;
    align-items: center;
  }

  .toast-item {
    padding: 0.55rem 1rem;
    font-size: 0.85rem;
    max-width: 100%;
    text-align: center;
  }

  .toast-enter-from,
  .toast-leave-to {
    transform: translateY(-16px);
  }
}

/* ── Confirm Dialog ─────────────────────────────────── */
.confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.confirm-message {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary, #1e293b);
  margin-bottom: 1.25rem;
  line-height: 1.6;
}

.confirm-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: center;
}
</style>

<style>
/*
 * Intentionally global: used by several components, element selectors / keyframes,
 * or rules whose look depends on cascade order against main.css and other global
 * styles (scoping would raise their specificity and change what wins).
 */
/* Both classes, to win over .glass-panel whichever stylesheet comes last: its see-through
   background let the page show behind the question */
.confirm-dialog.glass-panel {
  background: white;
  border-radius: var(--radius-lg, 1rem);
  padding: 1.5rem 2rem;
  max-width: 360px;
  width: 90%;
  text-align: center;
}

.btn-danger {
  background: #dc2626;
  color: white;
  border: none;
}
.btn-danger:hover {
  background: #dc2626;
}
</style>
