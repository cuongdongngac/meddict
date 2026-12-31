<script setup>
import { DICT_META } from '../lib/dictMeta.mjs';
import { useI18n } from '../lib/bilingual.mjs';
const { t } = useI18n();
const logo = DICT_META.logo || null;
</script>

<template>
  <div class="dict-hero">
    <img v-if="logo && logo.src" class="dict-hero-logo" :src="logo.src" :alt="logo.alt || t.siteTitle" width="54" height="54" />
    <div class="dict-hero-text">
      <h1>{{ t.heroTitle }}</h1>
      <p class="dict-tagline">{{ t.heroTag }}</p>
    </div>
  </div>
</template>
