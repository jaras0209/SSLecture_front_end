<template>
  <div class="notfound-wrapper">
    <div class="glass-panel notfound-card text-center">
      <div class="icon-hero"><AppIcon name="lost" /></div>
      <h1 class="notfound-code">404</h1>
      <h2 class="notfound-title">{{ $t('notFound.title') }}</h2>
      <p class="notfound-desc">{{ $t('notFound.desc') }}</p>
      <button class="btn btn-primary mt-4" @click="goHome">{{ $t('notFound.goHome') }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { useRouter } from 'vue-router'
const router = useRouter()
function goHome() {
  router.push('/')
}
</script>

<style scoped>
.notfound-wrapper {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
}
.notfound-card {
  max-width: 420px;
  width: 100%;
  padding: 3rem 2rem;
}
.notfound-code {
  font-size: 5rem;
  font-weight: 700;
  background: linear-gradient(135deg, var(--primary), var(--secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  line-height: 1;
  margin-bottom: 0.5rem;
}
.notfound-title {
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.75rem;
}
.notfound-desc {
  color: var(--text-secondary);
  font-size: 0.95rem;
}
</style>
