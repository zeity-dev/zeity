<script setup lang="ts">
import type { MailLocale } from '~~/shared/types/mail';
import MailLayout from './layouts/MailLayout.vue';

defineProps<{
  otp: string;
  locale: MailLocale;
}>();
</script>

<template>
  <MailLayout :preview="$t('emails.verify.subject')" :locale="locale">
    <ESubject>{{ $t('emails.verify.subject') }}</ESubject>

    <EHeading
      as="h1"
      style="margin: 0 0 16px; font-size: 20px; line-height: 28px; font-weight: 700"
    >
      {{ $t('emails.verify.subject') }}
    </EHeading>

    <EText style="margin: 0 0 16px">{{ $t('emails.verify.instructions') }}</EText>
    <EText
      style="
        margin: 0 0 16px;
        font-size: 24px;
        line-height: 32px;
        font-weight: 700;
        text-align: center;
      "
    >
      {{ otp }}
    </EText>
  </MailLayout>
</template>
