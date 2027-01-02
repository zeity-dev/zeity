<script setup lang="ts">
defineProps<{
  href: string;
}>();
</script>

<template>
  <EButton
    :href="href"
    referrerpolicy="strict-origin"
    style="
      display: inline-block;
      margin: 8px auto;
      padding: 6px 10px;
      color: #44403c;
      background-color: #38bdf8;
      border-radius: 6px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      text-align: center;
      text-decoration: none;
    "
  >
    <slot />
  </EButton>
</template>
