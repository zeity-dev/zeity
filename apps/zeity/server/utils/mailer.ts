import { getCookie, useRuntimeConfig, type RequestEvent } from 'nuxt/server';
import { createConsola } from 'consola';
import { createEmail, type Attachment, type EmailAddress } from 'unemail';
import smtpDriver from 'unemail/drivers/smtp';
import type { MailLocale } from '~~/shared/types/mail';
import { useMailTemplate } from './mail-template';
import logoDataUri from '../../app/emails/assets/zeity-logo.png?inline';

type MailTo = EmailAddress | EmailAddress[];
type MailContent = { html?: string; text: string } | { html: string; text?: string };

type SendMailOptions = {
  to: MailTo;
  cc?: MailTo;
  bcc?: MailTo;
  subject: string;
  attachments?: readonly Attachment[];
} & MailContent;

type RenderedMail = {
  html: string;
  text?: string;
  subject?: string;
};

const logger = createConsola({}).withTag('mailer');
let driver: ReturnType<typeof smtpDriver> | undefined;

const logoDataUriMatch = logoDataUri.match(/^data:image\/png;base64,(.+)$/);
if (!logoDataUriMatch) {
  throw new Error('Email logo asset did not compile to an inline PNG');
}

const emailLogoAttachment: Attachment = {
  filename: 'zeity-logo.png',
  content: logoDataUriMatch[1],
  encoding: 'base64',
  contentType: 'image/png',
  disposition: 'inline',
  cid: 'zeity-logo',
};

function resolveMailLocale(locale: string | undefined, fallback: MailLocale): MailLocale {
  if (locale === 'de' || locale === 'en') {
    return locale;
  }

  return fallback;
}

function requireMailSubject(subject: string | undefined): string {
  if (!subject) {
    throw new Error('Email template did not provide a subject');
  }

  return subject;
}

function sendRenderedMail(to: EmailAddress, mail: RenderedMail) {
  return sendMail({
    to,
    subject: requireMailSubject(mail.subject),
    html: mail.html,
    text: mail.text,
    attachments: [emailLogoAttachment],
  });
}

async function sendMail(options: SendMailOptions) {
  if (!driver) {
    throw new Error('No mailer driver available, cannot send mail');
  }

  if (!options.to) {
    logger.warn('Could not send mail: No recipient specified', options.subject);
    throw new Error('No recipient specified');
  }

  const from = useRuntimeConfig().mailer.from;

  const email = createEmail({ driver });
  const info = await email
    .send({
      from,
      to: options.to,
      cc: options.cc,
      bcc: options.bcc,
      subject: options.subject,
      text: options.text || '',
      html: options.html,
      attachments: options.attachments,
    })
    .catch(e => {
      logger.error('Sending mail failed', e);
    });

  if (info?.error) {
    logger.error('Sending mail failed', info.error);
  }

  logger.debug('Message sent: %s', info);
}

async function sendWelcomeMail(to: EmailAddress, otp: string, locale: MailLocale) {
  return sendRenderedMail(
    to,
    await useMailTemplate().renderWelcomeMail(
      {
        name: to.name ?? to.email,
        otp,
      },
      locale,
    ),
  );
}

async function sendVerificationMail(to: EmailAddress, otp: string, locale: MailLocale) {
  return sendRenderedMail(
    to,
    await useMailTemplate().renderVerificationMail({ otp }, locale),
  );
}

async function sendPasswordResetMail(to: EmailAddress, link: string, locale: MailLocale) {
  return sendRenderedMail(
    to,
    await useMailTemplate().renderPasswordResetMail({ link }, locale),
  );
}

async function sendPasswordResetConfirmationMail(to: EmailAddress, locale: MailLocale) {
  return sendRenderedMail(
    to,
    await useMailTemplate().renderPasswordResetConfirmationMail({ email: to.email }, locale),
  );
}

async function sendOrganisationInviteMail(
  to: EmailAddress,
  organisation: string,
  link: string,
  locale: MailLocale,
) {
  return sendRenderedMail(
    to,
    await useMailTemplate().renderOrganisationInviteMail({ organisation, link }, locale),
  );
}

async function sendJoinRequestMail(
  to: EmailAddress,
  props: {
    organisation: string;
    userName: string;
    requesterMessage?: string;
    link: string;
  },
  locale: MailLocale,
) {
  return sendRenderedMail(to, await useMailTemplate().renderJoinRequestMail(props, locale));
}

export function useMailer(event: RequestEvent) {
  const requestLocale = resolveMailLocale(getCookie(event, 'zeity_lang'), 'en');

  try {
    const smtp = useRuntimeConfig().mailer?.smtp;
    driver ??= smtpDriver(smtp);
  } catch (e) {
    logger.error('Failed to create mailer driver', e);
  }

  return {
    sendMail,
    sendJoinRequestMail: (
      to: EmailAddress,
      props: {
        organisation: string;
        userName: string;
        requesterMessage?: string;
        link: string;
      },
      locale?: string,
    ) =>
      sendJoinRequestMail(to, props, resolveMailLocale(locale, requestLocale)),
    sendOrganisationInviteMail: (to: EmailAddress, organisation: string, link: string) =>
      sendOrganisationInviteMail(to, organisation, link, requestLocale),
    sendPasswordResetConfirmationMail: (to: EmailAddress) =>
      sendPasswordResetConfirmationMail(to, requestLocale),
    sendPasswordResetMail: (to: EmailAddress, link: string) =>
      sendPasswordResetMail(to, link, requestLocale),
    sendVerificationMail: (to: EmailAddress, otp: string) =>
      sendVerificationMail(to, otp, requestLocale),
    sendWelcomeMail: (to: EmailAddress, otp: string) => sendWelcomeMail(to, otp, requestLocale),
  };
}
