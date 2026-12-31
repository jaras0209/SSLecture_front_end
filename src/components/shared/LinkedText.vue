<template>
  <!-- One line: white space between the parts would show -->
  <span class="linked-text"
    ><template v-for="(part, i) in parts" :key="i"
      ><a v-if="part.href" :href="part.href" target="_blank" rel="noopener noreferrer">{{
        part.text
      }}</a
      ><template v-else>{{ part.text }}</template></template
    ></span
  >
</template>

<script setup lang="ts">
/** Text people typed, with the web addresses in it as links (opened in a new tab) */
import { computed } from 'vue'
import { splitLinks } from '@/utils/links'

const props = defineProps<{ text: string }>()

const parts = computed(() => splitLinks(props.text))
</script>

<style scoped>
/* A long address must not push the card wider than a phone */
.linked-text {
  overflow-wrap: anywhere;
}

.linked-text a {
  color: #1d4ed8;
  text-decoration: underline;
}
</style>
