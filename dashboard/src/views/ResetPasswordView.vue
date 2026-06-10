<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { api } from "../api";

const route = useRoute();
const router = useRouter();
const password = ref("");
const confirmPassword = ref("");
const showPassword = ref(false);
const showConfirmPassword = ref(false);
const error = ref("");
const success = ref("");
const loading = ref(false);
const token = computed(() => typeof route.query.token === "string" ? route.query.token : "");

const submit = async () => {
  error.value = "";
  success.value = "";
  if (!token.value) {
    error.value = "Password reset link is invalid.";
    return;
  }
  if (password.value.length < 8) {
    error.value = "Password must be at least 8 characters.";
    return;
  }
  if (password.value !== confirmPassword.value) {
    error.value = "Passwords do not match.";
    return;
  }

  loading.value = true;
  try {
    await api.post("/auth/reset-password", { token: token.value, password: password.value });
    success.value = "Password reset. You can now log in.";
    password.value = "";
    confirmPassword.value = "";
  } catch (err: any) {
    const details = err?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    error.value = String(firstDetail || err?.response?.data?.error?.message || "Could not reset password.");
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div class="loginBrand">
    <img src="../assets/images/logoDarkBlue.png" alt="Loqta" />
  </div>

  <form class="login-card" novalidate @submit.prevent="submit">
    <!-- <button type="button" class="link-button login-link" @click="router.push('/login')">Back to login</button> -->
    <h1>Reset Password</h1>
    <label>
      New Password
      <span class="password-field">
        <input v-model="password" :type="showPassword ? 'text' : 'password'" />
        <button type="button" class="password-toggle" @click="showPassword = !showPassword">
          {{ showPassword ? "Hide" : "Show" }}
        </button>
      </span>
    </label>
    <label>
      Confirm Password
      <span class="password-field">
        <input v-model="confirmPassword" :type="showConfirmPassword ? 'text' : 'password'" />
        <button type="button" class="password-toggle" @click="showConfirmPassword = !showConfirmPassword">
          {{ showConfirmPassword ? "Hide" : "Show" }}
        </button>
      </span>
    </label>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="success" class="success">{{ success }}</p>
    <button class="login-submit" :disabled="loading || Boolean(success)">
      <span v-if="loading" class="button-spinner" aria-label="Resetting password"></span>
      {{ loading ? "Resetting..." : "Reset password" }}
    </button>
  </form>
</template>
