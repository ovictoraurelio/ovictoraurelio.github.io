<template>
  <div class="contact-page site-shell">
    <div class="page-intro">
      <p class="eyebrow">{{ $t('ui.contact.eyebrow') }}</p>
      <h1>{{ $t('ui.contact.title') }}</h1>
      <p>{{ $t('ui.contact.description') }}</p>
    </div>
    <div class="contact-layout">
      <aside class="contact-aside">
        <h2>{{ $t('ui.contact.direct') }}</h2>
        <a class="contact-direct" href="mailto:contact@victoraurelio.com"
          >contact@victoraurelio.com<AppIcon name="external"
        /></a>
        <p class="contact-location">
          <AppIcon name="pin" />{{ $t('infos.location') }}
        </p>
        <div class="meeting-note">
          <h2>{{ $t('ui.contact.meeting') }}</h2>
          <p>{{ $t('ui.contact.meetingDescription') }}</p>
          <RouterLink class="button button-outline" to="/calendar"
            >{{ $t('scheduleMeeting') }}<AppIcon name="external"
          /></RouterLink>
        </div>
      </aside>
      <form
        class="contact-form"
        @focusin="revealControl"
        @submit.prevent="submitForm"
        @invalid.capture="recordNativeInvalid"
        @input="updateValidation"
        @reset="resetValidation">
        <p class="form-hint">{{ $t('ui.contact.hint') }}</p>
        <fieldset :disabled="isSubmitting">
          <div class="form-row">
            <div class="form-group">
              <label for="name">{{ $t('contact.form.name') }}</label
              ><input
                id="name"
                v-model="formData.name"
                name="name"
                type="text"
                autocomplete="name"
                :placeholder="$t('contact.form.namePlaceholder')"
                :aria-invalid="
                  validationField === 'name' || nativeInvalidFields.name
                    ? true
                    : undefined
                "
                :aria-describedby="
                  validationField === 'name' ? 'field-error' : undefined
                "
                required />
              <p
                v-if="validationField === 'name'"
                id="field-error"
                class="field-error"
                role="alert">
                {{ $t('ui.contact.validation.' + validationErrorKey) }}
              </p>
            </div>
            <div class="form-group">
              <label for="phone">{{ $t('contact.form.phone') }}</label
              ><input
                id="phone"
                v-model="formData.phone"
                name="phone"
                type="tel"
                autocomplete="tel"
                :placeholder="$t('contact.form.phonePlaceholder')"
                :aria-invalid="
                  validationField === 'phone' || nativeInvalidFields.phone
                    ? true
                    : undefined
                "
                :aria-describedby="
                  validationField === 'phone' ? 'field-error' : undefined
                "
                required />
              <p
                v-if="validationField === 'phone'"
                id="field-error"
                class="field-error"
                role="alert">
                {{ $t('ui.contact.validation.' + validationErrorKey) }}
              </p>
            </div>
          </div>
          <div class="form-group">
            <label for="email">{{ $t('contact.form.email') }}</label
            ><input
              id="email"
              v-model="formData.email"
              name="email"
              type="email"
              autocomplete="email"
              :placeholder="$t('contact.form.emailPlaceholder')"
              :aria-invalid="
                validationField === 'email' || nativeInvalidFields.email
                  ? true
                  : undefined
              "
              :aria-describedby="
                validationField === 'email' ? 'field-error' : undefined
              "
              required />
            <p
              v-if="validationField === 'email'"
              id="field-error"
              class="field-error"
              role="alert">
              {{ $t('ui.contact.validation.' + validationErrorKey) }}
            </p>
          </div>
          <div class="form-group">
            <label for="message">{{ $t('contact.form.message') }}</label
            ><textarea
              id="message"
              v-model="formData.message"
              name="message"
              rows="5"
              :placeholder="$t('contact.form.messagePlaceholder')"
              :aria-invalid="
                validationField === 'message' || nativeInvalidFields.message
                  ? true
                  : undefined
              "
              :aria-describedby="
                validationField === 'message' ? 'field-error' : undefined
              "
              required></textarea>
            <p
              v-if="validationField === 'message'"
              id="field-error"
              class="field-error"
              role="alert">
              {{ $t('ui.contact.validation.' + validationErrorKey) }}
            </p>
          </div>
          <div class="form-submit">
            <button
              ref="submitButton"
              class="button"
              type="submit"
              :disabled="isSubmitting"
              @keydown.enter.space="$event.repeat && $event.preventDefault()">
              {{
                $t(
                  isSubmitting ? 'contact.form.sending' : 'contact.form.submit'
                )
              }}<AppIcon name="arrow" />
            </button>
            <p>
              {{ $t('ui.contact.privacy') }}
              <RouterLink to="/privacy">{{ $t('footer.privacy') }}</RouterLink>
            </p>
          </div>
        </fieldset>
        <div
          v-if="formStatus"
          ref="status"
          class="form-status"
          :class="formStatus.type"
          :role="formStatus.type === 'error' ? 'alert' : 'status'">
          {{ $t(formStatus.messageKey) }}
        </div>
      </form>
    </div>
  </div>
</template>

<script>
import { getDeviceInfo } from '../services/tracking'
import AppIcon from '../components/AppIcon.vue'

function hasVisibleFocus(element) {
  try {
    return element.matches(':focus-visible')
  } catch (error) {
    if (error.name === 'SyntaxError') return false
    throw error
  }
}

const REQUEST_TIMEOUT_MS = 8000
const FIELD_LIMITS = {
  name: 120,
  phone: 40,
  email: 120,
  message: 2000
}

const CONTACT_WEBHOOK =
  import.meta.env.VITE_CONTACT_WEBHOOK ||
  'https://victoraurelio-736449130143.us-central1.run.app/webhooks/contact-message'

const sanitizeText = (value = '', maxLength = 2000) =>
  `${value || ''}`
    .trim()
    .replace(/[ \t]+/g, ' ')
    .slice(0, maxLength)

const isLikelyEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '')

const getValidationError = (formData) => {
  if (!formData.name || !formData.name.trim()) {
    return 'nameRequired'
  }

  if (formData.name.length > FIELD_LIMITS.name) {
    return 'nameTooLong'
  }

  if (!formData.phone || !formData.phone.trim()) {
    return 'phoneRequired'
  }

  if (formData.phone.length > FIELD_LIMITS.phone) {
    return 'phoneTooLong'
  }

  if (!formData.email || !formData.email.trim()) {
    return 'emailRequired'
  }

  if (!isLikelyEmail(formData.email)) {
    return 'emailInvalid'
  }

  if (formData.email.length > FIELD_LIMITS.email) {
    return 'emailTooLong'
  }

  if (!formData.message || !formData.message.trim()) {
    return 'messageRequired'
  }

  if (formData.message.length > FIELD_LIMITS.message) {
    return 'messageTooLong'
  }

  return null
}

const buildRequestBody = (formData, deviceInfo) => ({
  name: sanitizeText(formData.name, FIELD_LIMITS.name),
  phone: sanitizeText(formData.phone, FIELD_LIMITS.phone),
  email: sanitizeText(formData.email, FIELD_LIMITS.email),
  message: sanitizeText(formData.message, FIELD_LIMITS.message),
  timestamp: new Date().toISOString(),
  device: deviceInfo.device,
  browser: deviceInfo.browser,
  currentPage:
    (typeof window !== 'undefined' && window.location?.pathname) || '/',
  screen: deviceInfo.screen
})

const postJSON = async (url, body) => {
  const controller = new AbortController()
  const timeout = setTimeout(() => {
    controller.abort()
  }, REQUEST_TIMEOUT_MS)

  try {
    return await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      credentials: 'omit',
      signal: controller.signal,
      body: JSON.stringify(body)
    })
  } finally {
    clearTimeout(timeout)
  }
}

export default {
  name: 'Contact',
  components: { AppIcon },
  data() {
    return {
      formData: {
        name: '',
        phone: '',
        email: '',
        message: ''
      },
      isSubmitting: false,
      privacyFocusY: null,
      formStatus: null,
      validationErrorKey: null,
      nativeInvalidFields: {}
    }
  },
  computed: {
    validationField() {
      return (
        Object.keys(FIELD_LIMITS).find((field) =>
          this.validationErrorKey?.startsWith(field)
        ) || null
      )
    }
  },
  methods: {
    revealControl({ target }) {
      // Measure after the browser has scrolled the newly focused control.
      requestAnimationFrame(() => {
        if (document.activeElement !== target || !hasVisibleFocus(target)) return
        this.scrollAboveNotice(target)
        // Preserve the link only until the visitor scrolls away from it.
        if (this.isSubmitting && target.matches('.form-submit a')) {
          this.privacyFocusY = window.scrollY
        }
      })
    },
    scrollAboveNotice(target) {
      const notice = document.querySelector('.cookie-consent-banner')
      if (!notice) return
      const banner = notice.getBoundingClientRect()
      const control = target.getBoundingClientRect()
      if (control.right <= banner.left || control.left >= banner.right) return

      const header = document.querySelector('.site-header')
      const top = header?.getBoundingClientRect().bottom || 0
      const label = target.labels?.[0] || target
      const labelTop = label.getBoundingClientRect().top
      if (target.matches('input, textarea')) {
        const style = getComputedStyle(target)
        const line = parseFloat(style.lineHeight)
        const start = control.top + target.clientTop + parseFloat(style.paddingTop)
        const space = banner.top - top
        // If the label and first line cannot fit together, keep the writing visible.
        if (space >= line && start + line - labelTop > space) {
          if (start < top || start + line > banner.top) {
            window.scrollBy(0, start - top - (space - line) / 2)
          }
          return
        }
      }
      const above = labelTop - top - 8
      const below = control.bottom + 8 - banner.top
      if (above < 0) window.scrollBy(0, above)
      else if (below > 0) window.scrollBy(0, Math.min(above, below))
    },
    recordNativeInvalid(event) {
      this.nativeInvalidFields[event.target.name] = true
    },
    updateValidation(event) {
      this.validationErrorKey = null
      const field = event.target
      if (Object.hasOwn(this.nativeInvalidFields, field.name)) {
        this.nativeInvalidFields[field.name] = !field.validity.valid
      }
    },
    resetValidation() {
      this.validationErrorKey = null
      this.nativeInvalidFields = {}
    },
    revealStatus(previousY) {
      const status = this.$refs.status
      if (!status) return
      // On narrow screens the browser can anchor to the aside below the form.
      const panel = status.getBoundingClientRect()
      const shift = window.scrollY - previousY
      if (document.activeElement !== document.body) {
        if (shift) window.scrollBy(0, -shift)
        return
      }

      const range = document.createRange()
      range.selectNodeContents(status)
      const text = range.getBoundingClientRect()
      const banner = document
        .querySelector('.cookie-consent-banner')
        ?.getBoundingClientRect()
      const bottom =
        banner && text.left < banner.right && text.right > banner.left
          ? banner.top
          : window.innerHeight
      const delta = text.bottom + shift > bottom ? panel.bottom - bottom : -shift
      if (delta) window.scrollBy(0, delta)
    },
    async submitForm() {
      if (this.isSubmitting) return
      const hadStatus = this.formStatus !== null
      this.formStatus = null
      this.validationErrorKey = getValidationError(this.formData)
      if (this.validationErrorKey) {
        this.$nextTick(() =>
          document.getElementById(this.validationField)?.focus()
        )
        return
      }
      // Disabling the fieldset blurs the keyboard user's submit button.
      const button = this.$refs.submitButton
      const retryFromButton = hasVisibleFocus(button)
      let submitY = window.scrollY
      if (hadStatus) {
        // Removing a previous alert can move the viewport through scroll anchoring.
        this.$nextTick(() => {
          submitY = window.scrollY
        })
      }
      this.privacyFocusY = null
      this.isSubmitting = true

      const deviceInfo = getDeviceInfo()
      const payload = buildRequestBody(this.formData, deviceInfo)

      try {
        const response = await postJSON(CONTACT_WEBHOOK, payload)
        const hasSucceeded = response?.ok

        if (hasSucceeded) {
          this.resetValidation()
          this.formStatus = {
            type: 'success',
            messageKey: 'contact.form.successMessage'
          }
          this.formData = {
            name: '',
            phone: '',
            email: '',
            message: ''
          }
        } else {
          this.formStatus = {
            type: 'error',
            messageKey: 'contact.form.errorMessage'
          }
        }
      } catch (error) {
        console.error('Error submitting form:', error)
        this.formStatus = {
          type: 'error',
          messageKey: 'contact.form.errorMessage'
        }
      } finally {
        this.isSubmitting = false
        // Leave the page alone if the visitor moved on while awaiting the reply.
        const y = window.scrollY
        const active = document.activeElement
        if (
          (active === document.body && y === submitY) ||
          (y === this.privacyFocusY &&
            this.$el.contains(active) &&
            active.matches('.form-submit a'))
        ) {
          this.$nextTick(() => {
            this.revealStatus(y)
            if (
              retryFromButton &&
              this.formStatus.type === 'error' &&
              document.activeElement === document.body &&
              document.hasFocus() &&
              button.isConnected
            ) {
              button.focus({ preventScroll: true })
            }
          })
        }
      }
    }
  }
}
</script>
