<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { api } from "../api";
import { useAuthStore, type Role } from "../stores/auth";
import PhoneInput from "../components/PhoneInput.vue";

const auth = useAuthStore();
const formError = ref("");
const savedMessage = ref("");
const saving = ref(false);
const phoneValid = ref(true);
const passwordError = ref("");
const passwordMessage = ref("");
const changingPassword = ref(false);
const showCurrentPassword = ref(false);
const showNewPassword = ref(false);
const showConfirmPassword = ref(false);
const form = reactive({
  name: "",
  email: "",
  phone: "",
  role: "" as Role | ""
});
const passwordForm = reactive({
  currentPassword: "",
  newPassword: "",
  confirmPassword: ""
});

const load = async () => {
  const { data } = await api.get("/auth/me");
  form.name = data.data.name ?? "";
  form.email = data.data.email ?? "";
  form.phone = data.data.phone ?? "";
  form.role = data.data.role ?? "";
};

const validateForm = () => {
  if (form.name.trim().length < 2) return "Name must be at least 2 characters.";
  if (!form.email.trim() && !form.phone.trim()) return "Add an email or phone.";
  if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return "Enter a valid email.";
  if (form.phone.trim() && !phoneValid.value) return "Enter a valid phone number.";
  return "";
};

const validatePasswordForm = () => {
  if (!passwordForm.currentPassword) return "Enter your current password.";
  if (passwordForm.newPassword.length < 8) return "New password must be at least 8 characters.";
  if (passwordForm.newPassword !== passwordForm.confirmPassword) return "Passwords do not match.";
  return "";
};

const save = async () => {
  formError.value = validateForm();
  savedMessage.value = "";
  if (formError.value || !auth.user?._id) return;

  const payload: Record<string, unknown> = {
    name: form.name.trim(),
    email: form.email.trim() || undefined,
    phone: form.phone.trim() || undefined
  };

  saving.value = true;
  try {
    await api.patch(`/users/${auth.user._id}`, payload);
    await auth.me();
    savedMessage.value = "Profile saved.";
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save profile.");
  } finally {
    saving.value = false;
  }
};

const changePassword = async () => {
  passwordError.value = validatePasswordForm();
  passwordMessage.value = "";
  if (passwordError.value) return;

  changingPassword.value = true;
  try {
    await api.post("/auth/change-password", {
      currentPassword: passwordForm.currentPassword,
      newPassword: passwordForm.newPassword
    });
    passwordForm.currentPassword = "";
    passwordForm.newPassword = "";
    passwordForm.confirmPassword = "";
    passwordMessage.value = "Password changed.";
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    passwordError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not change password.");
  } finally {
    changingPassword.value = false;
  }
};

onMounted(load);
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1>My Profile</h1>
      <span class="pill">{{ form.role || "user" }}</span>
    </header>

    <form class="stack-form" novalidate @submit.prevent="save" style="margin-bottom:30px;">
      <p v-if="formError" class="error">{{ formError }}</p>
      <p v-if="savedMessage" class="success">{{ savedMessage }}</p>

      <label>
        <span style="margin-bottom:5px;display:block;">Name</span>
        <input v-model="form.name" placeholder="Full name" />
      </label>
      <label>
        <span style="margin-bottom:5px;display:block;">Email</span>
        <input v-model="form.email" type="email" placeholder="user@example.com" />
      </label>
      <label>
        <span style="margin-bottom:5px;display:block;">Phone</span>
        <PhoneInput v-model="form.phone" v-model:is-valid="phoneValid" />
      </label>

      <div class="sheet-actions">
        <button :disabled="saving">{{ saving ? "Saving..." : "Save profile" }}</button>
      </div>
    </form>

    <form class="stack-form" novalidate @submit.prevent="changePassword">
      <h2>Change Password</h2>

      <label>
        <span style="margin-bottom:5px;display:block;">Current Password</span>
        <span class="password-field">
          <input v-model="passwordForm.currentPassword" :type="showCurrentPassword ? 'text' : 'password'" />
          <button type="button" class="password-toggle" @click="showCurrentPassword = !showCurrentPassword">
            {{ showCurrentPassword ? "Hide" : "Show" }}
          </button>
        </span>
      </label>

      <label>
        <span style="margin-bottom:5px;display:block;">New Password</span>
        <span class="password-field">
          <input v-model="passwordForm.newPassword" :type="showNewPassword ? 'text' : 'password'" />
          <button type="button" class="password-toggle" @click="showNewPassword = !showNewPassword">
            {{ showNewPassword ? "Hide" : "Show" }}
          </button>
        </span>
      </label>

      <label>
        <span style="margin-bottom:5px;display:block;">Confirm Password</span>
        <span class="password-field">
          <input v-model="passwordForm.confirmPassword" :type="showConfirmPassword ? 'text' : 'password'" />
          <button type="button" class="password-toggle" @click="showConfirmPassword = !showConfirmPassword">
            {{ showConfirmPassword ? "Hide" : "Show" }}
          </button>
        </span>
      </label>

      <p v-if="passwordError" class="error">{{ passwordError }}</p>
      <p v-if="passwordMessage" class="success">{{ passwordMessage }}</p>

      <div class="sheet-actions">
        <button :disabled="changingPassword">{{ changingPassword ? "Changing..." : "Change password" }}</button>
      </div>
    </form>
  </section>
</template>
