<script setup lang="ts">
import { useRuntimeConfig } from 'nuxt/server';
import type { MailLocale } from '~~/shared/types/mail';
import MailLayout from './layouts/MailLayout.vue';

defineProps<{
  name: string;
  otp: string;
  locale: MailLocale;
}>();

const appName = useRuntimeConfig().public.appName;
</script>

<template>
  <MailLayout :preview="$t('emails.welcome.preview', { appName })" :locale="locale">
    <ESubject>{{ $t('emails.welcome.subject', { appName }) }}</ESubject>

    <EHeading
      as="h1"
      style="margin: 0 0 16px; font-size: 20px; line-height: 28px; font-weight: 700"
    >
      {{ $t('emails.welcome.subject', { appName }) }}
    </EHeading>

    <EText style="margin: 0 0 16px">{{ $t('emails.welcome.greeting', { name }) }}</EText>
    <EText style="margin: 0 0 16px">
      {{ $t('emails.welcome.thanks', { appName }) }}
    </EText>

    <ESection style="text-align: center">
      <EText style="margin: 0 0 16px">
        {{ $t('emails.welcome.otpInstruction') }}
      </EText>
      <EText style="margin: 0 0 16px; font-size: 24px; line-height: 32px; font-weight: 700">
        {{ otp }}
      </EText>
      <EText style="margin: 0 0 16px">{{ $t('emails.welcome.otpValidity') }}</EText>
    </ESection>

    <EText style="margin: 0 0 16px">
      {{ $t('emails.welcome.ignore', { appName }) }}
    </EText>
  </MailLayout>
</template>
