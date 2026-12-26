<template>
  <LazySomeComponent />
  <GlobalComponent />
  <NuxtPage />
  <NuxtLink to="/test">
    Test link
  </NuxtLink>
</template>

<script setup>
useSeoMeta({
  ogSiteName: 'Nuxt test app',
})
await new Promise(resolve => setTimeout(resolve, 1))
useHead({
  title: 'My App',
})
</script>
