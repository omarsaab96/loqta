<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { api } from "../api";
import { DashboardAccessError, useAuthStore } from "../stores/auth";

const email = ref("owner@loqta.local");
const password = ref("ChangeMe123!");
const showPassword = ref(false);
const resetContact = ref("");
const error = ref("");
const resetMessage = ref("");
const resetError = ref("");
const forgotMode = ref(false);
const resetLoading = ref(false);
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const submit = async () => {
  error.value = "";
  try {
    await auth.login(email.value, password.value);
    router.push(typeof route.query.redirect === "string" ? route.query.redirect : "/");
  } catch (err) {
    error.value = err instanceof DashboardAccessError ? "This account cannot access the dashboard." : "Invalid credentials";
  }
};

const openForgotPassword = () => {
  forgotMode.value = true;
  resetError.value = "";
  resetMessage.value = "";
  resetContact.value = email.value.trim();
};

const backToLogin = () => {
  forgotMode.value = false;
  resetError.value = "";
  resetMessage.value = "";
};

const submitForgotPassword = async () => {
  resetError.value = "";
  resetMessage.value = "";
  const contact = resetContact.value.trim();
  if (!contact) {
    resetError.value = "Enter your email.";
    return;
  }
  if (!/^\S+@\S+\.\S+$/.test(contact)) {
    resetError.value = "Enter a valid email.";
    return;
  }
  resetLoading.value = true;
  try {
    const { data } = await api.post("/auth/forgot-password", { email: contact });
    resetMessage.value = data.data?.message ?? "If that account exists, password reset instructions will be sent.";
  } catch (err: any) {
    const details = err?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    resetError.value = String(firstDetail || err?.response?.data?.error?.message || "Could not request password reset.");
  } finally {
    resetLoading.value = false;
  }
};
</script>

<template>
  <div class="loginBrand">
    <img src="../assets/images/logoDarkBlue.png" alt="Loqta" />
  </div>

  <form v-if="!forgotMode" class="login-card" @submit.prevent="submit">
    <h1>Login</h1>
    <label>Email<input v-model="email" type="email" /></label>
    <label>
      Password
      <span class="password-field">
        <input v-model="password" :type="showPassword ? 'text' : 'password'" />
        <button type="button" class="password-toggle" @click="showPassword = !showPassword">
          {{ showPassword ? "Hide" : "Show" }}
        </button>
      </span>
    </label>
    <button type="button" class="link-button login-link" @click="openForgotPassword">Forgot password?</button>
    <p v-if="error" class="error">{{ error }}</p>
    <button class="login-submit" :disabled="auth.loading">
      <span v-if="auth.loading" class="button-spinner" aria-label="Logging in"></span>
      {{ auth.loading ? "Logging in..." : "Login" }}
    </button>
  </form>

  <form v-else class="login-card" @submit.prevent="submitForgotPassword">
    <button type="button" class="link-button login-link" @click="backToLogin">Back to login</button>

    <h1>Forgot Password</h1>
    <label>Email<input v-model="resetContact" type="email" /></label>
    <p v-if="resetError" class="error">{{ resetError }}</p>
    <p v-if="resetMessage" class="success">{{ resetMessage }}</p>
    <button class="login-submit" :disabled="resetLoading">
      <span v-if="resetLoading" class="button-spinner" aria-label="Sending reset"></span>
      {{ resetLoading ? "Sending..." : "Send reset instructions" }}
    </button>
  </form>
</template>
