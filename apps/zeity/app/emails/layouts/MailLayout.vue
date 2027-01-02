<script setup lang="ts">
import { useRuntimeConfig } from 'nuxt/server';
import type { MailLocale } from '~~/shared/types/mail';

defineProps<{
  preview: string;
  locale: MailLocale;
}>();

const appName = useRuntimeConfig().public.appName;
</script>

<template>
  <EHtml :lang="locale">
    <EHead>
      <title>{{ preview }}</title>
    </EHead>

    <EBody style="font-family: Arial, sans-serif">
      <EPreview>{{ preview }}</EPreview>
      <EContainer
        style="
          max-width: 600px;
          margin: auto;
          padding: 16px;
          color: #57534e;
          background-color: #ffffff;
          border-radius: 8px;
          box-shadow: 0 10px 15px -3px rgb(0 0 0 / 10%);
        "
      >
        <ESection>
          <slot />
        </ESection>

        <EText
          style="
            min-width: 0;
            margin: 0;
            color: #1c1917;
            font-size: 20px;
            line-height: 28px;
            font-weight: 700;
            text-align: center;
          "
        >
          <EImg
            src="cid:zeity-logo"
            width="40"
            height="40"
            alt="zeity"
            style="display: block; margin: auto"
          />
          {{ appName }}
        </EText>
      </EContainer>
    </EBody>
  </EHtml>
</template>
