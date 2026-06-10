<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { api } from "../api";
import PhoneInput from "../components/PhoneInput.vue";
import { formatLocalDateTime, mapsUrlFromLocation } from "../utils/format";
import { slugFromText } from "../utils/slug";

const profile = ref<any>(null);
const currencies = ref<any[]>([]);
const merchantTypes = ref<any[]>([]);
const branches = ref<any[]>([]);
const savedMessage = ref("");
const modalError = ref("");
const ownerPhoneValid = ref(true);
const showOwnerEdit = ref(false);
const showStoreEdit = ref(false);
const showVerification = ref(false);
const uploadingVerification = ref(false);
const passwordError = ref("");
const passwordMessage = ref("");
const changingPassword = ref(false);
const showCurrentPassword = ref(false);
const showNewPassword = ref(false);
const showConfirmPassword = ref(false);
const verificationInput = ref<HTMLInputElement | null>(null);
const verificationFiles = ref<File[]>([]);
const verificationProgress = ref<Record<string, number>>({});
const uploadedVerificationFiles = ref<Record<string, boolean>>({});
const ownerForm = reactive({ name: "", email: "", phone: "" });
const storeForm = reactive({ name: "", slug: "", city: "", area: "", address: "", longitude: 0, latitude: 0 });
const passwordForm = reactive({ currentPassword: "", newPassword: "", confirmPassword: "" });
const owner = computed(() => profile.value?.ownerUserId && typeof profile.value.ownerUserId === "object" ? profile.value.ownerUserId : null);
const merchantTypeName = computed(() => profile.value?.categoryId?.name ?? merchantTypes.value.find((type) => type._id === profile.value?.categoryId)?.name ?? "Not set");
const fulfillmentMethods = computed(() => profile.value?.fulfillmentMethods?.length ? profile.value.fulfillmentMethods.join(", ") : "Not set");
const storeLocation = computed(() => [profile.value?.city, profile.value?.area, profile.value?.address].filter(Boolean).join(", ") || "Not set");
const storeMapsUrl = computed(() => mapsUrlFromLocation(profile.value?.location));
const verificationStatusRaw = computed(() => profile.value?.verification?.status ?? "not_submitted");
const verificationStatus = computed(() => verificationStatusRaw.value.replace(/_/g, " "));
const canSubmitVerification = computed(() => verificationStatusRaw.value === "not_submitted");

const syncForms = () => {
  ownerForm.name = owner.value?.name ?? "";
  ownerForm.email = owner.value?.email ?? "";
  ownerForm.phone = owner.value?.phone ?? "";
  storeForm.name = profile.value?.name ?? "";
  storeForm.slug = profile.value?.slug ?? "";
  storeForm.city = profile.value?.city ?? "";
  storeForm.area = profile.value?.area ?? "";
  storeForm.address = profile.value?.address ?? "";
  storeForm.longitude = Number(profile.value?.location?.coordinates?.[0] ?? 0);
  storeForm.latitude = Number(profile.value?.location?.coordinates?.[1] ?? 0);
};

const loadProfile = async () => {
  const [profileResponse, currenciesResponse, merchantTypesResponse] = await Promise.all([
    api.get("/merchants/me"),
    api.get("/currencies/active"),
    api.get("/merchant-types/active")
  ]);
  profile.value = profileResponse.data.data;
  currencies.value = currenciesResponse.data.data;
  merchantTypes.value = merchantTypesResponse.data.data;
  syncForms();
  if (profile.value?.requiresBranches) {
    branches.value = (await api.get("/branches", { params: { page: 1, limit: 100 } })).data.data.items ?? [];
  } else {
    branches.value = [];
  }
};

onMounted(loadProfile);

const updateStoreName = (event: Event) => {
  storeForm.name = (event.target as HTMLInputElement).value;
  storeForm.slug = slugFromText(storeForm.name);
};

const errorMessage = (error: any, fallback: string) => {
  const details = error?.response?.data?.error?.details?.fieldErrors;
  const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
  return String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || fallback);
};

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
const fileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

const setVerificationProgress = (key: string, progress: number) => {
  verificationProgress.value = { ...verificationProgress.value, [key]: progress };
};

const markVerificationUploaded = (key: string) => {
  uploadedVerificationFiles.value = { ...uploadedVerificationFiles.value, [key]: true };
};

const openOwnerEdit = () => {
  modalError.value = "";
  savedMessage.value = "";
  syncForms();
  showOwnerEdit.value = true;
};

const openStoreEdit = () => {
  modalError.value = "";
  savedMessage.value = "";
  syncForms();
  showStoreEdit.value = true;
};

const saveOwner = async () => {
  modalError.value = "";
  if (ownerForm.name.trim().length < 2) {
    modalError.value = "Owner name must be at least 2 characters.";
    return;
  }
  if (ownerForm.phone.trim() && !ownerPhoneValid.value) {
    modalError.value = "Enter a valid phone number.";
    return;
  }
  try {
    await api.patch("/users/me", {
      name: ownerForm.name.trim(),
      email: ownerForm.email.trim() || undefined,
      phone: ownerForm.phone.trim() || undefined
    });
    showOwnerEdit.value = false;
    await loadProfile();
    savedMessage.value = "Owner account saved.";
  } catch (error: any) {
    modalError.value = errorMessage(error, "Could not save owner account.");
  }
};

const saveStore = async () => {
  modalError.value = "";
  if (storeForm.name.trim().length < 2) {
    modalError.value = "Store name must be at least 2 characters.";
    return;
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(storeForm.slug.trim())) {
    modalError.value = "Slug can only contain lowercase letters, numbers, and hyphens.";
    return;
  }
  const payload: Record<string, unknown> = {
    name: storeForm.name.trim(),
    slug: storeForm.slug.trim()
  };
  if (!profile.value?.requiresBranches) {
    Object.assign(payload, {
      city: storeForm.city.trim() || undefined,
      area: storeForm.area.trim() || undefined,
      address: storeForm.address.trim() || undefined,
      location: { coordinates: [Number(storeForm.longitude), Number(storeForm.latitude)] }
    });
  }
  try {
    await api.patch("/merchants/me", payload);
    showStoreEdit.value = false;
    await loadProfile();
    savedMessage.value = "Store details saved.";
  } catch (error: any) {
    modalError.value = errorMessage(error, "Could not save store details.");
  }
};

const validatePasswordForm = () => {
  if (!passwordForm.currentPassword) return "Enter your current password.";
  if (passwordForm.newPassword.length < 8) return "New password must be at least 8 characters.";
  if (passwordForm.newPassword !== passwordForm.confirmPassword) return "Passwords do not match.";
  return "";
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
    passwordError.value = errorMessage(error, "Could not change password.");
  } finally {
    changingPassword.value = false;
  }
};

const openVerification = () => {
  modalError.value = "";
  savedMessage.value = "";
  verificationFiles.value = [];
  verificationProgress.value = {};
  uploadedVerificationFiles.value = {};
  showVerification.value = true;
};

const selectVerificationFiles = (event: Event) => {
  modalError.value = "";
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
  const unsupported = files.find((file) => !allowedTypes.has(file.type));
  if (unsupported) {
    modalError.value = "Verification documents must be PDF, JPG, or PNG.";
    input.value = "";
    return;
  }
  const existingKeys = new Set(verificationFiles.value.map(fileKey));
  verificationFiles.value = [
    ...verificationFiles.value,
    ...files.filter((file) => !existingKeys.has(fileKey(file)))
  ];
  input.value = "";
};

const removeVerificationFile = (index: number) => {
  const removed = verificationFiles.value[index];
  verificationFiles.value = verificationFiles.value.filter((_, fileIndex) => fileIndex !== index);
  if (removed) {
    const key = fileKey(removed);
    const { [key]: _progress, ...nextProgress } = verificationProgress.value;
    const { [key]: _uploaded, ...nextUploaded } = uploadedVerificationFiles.value;
    verificationProgress.value = nextProgress;
    uploadedVerificationFiles.value = nextUploaded;
  }
};

const submitVerification = async () => {
  modalError.value = "";
  if (!verificationFiles.value.length) {
    modalError.value = "Upload at least one verification document.";
    return;
  }
  uploadingVerification.value = true;
  verificationProgress.value = Object.fromEntries(verificationFiles.value.map((file) => [fileKey(file), 0]));
  uploadedVerificationFiles.value = {};
  try {
    const documents: string[] = [];
    const startedAt = Date.now();
    for (const file of verificationFiles.value) {
      const key = fileKey(file);
      const body = new FormData();
      body.append("file", file);
      body.append("purpose", "verification_document");
      body.append("visibility", "private");
      const { data } = await api.post("/uploads", body, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (event) => {
          const loaded = Math.min(event.loaded, file.size);
          const progress = file.size ? Math.round((loaded / file.size) * 100) : 95;
          setVerificationProgress(key, Math.min(progress, 95));
        }
      });
      documents.push(data.data.url);
      await wait(350);
      setVerificationProgress(key, 100);
      markVerificationUploaded(key);
    }
    const elapsed = Date.now() - startedAt;
    if (elapsed < 1200) await wait(1200 - elapsed);
    await api.patch("/merchants/me/verification", { documents });
    showVerification.value = false;
    verificationFiles.value = [];
    await loadProfile();
    savedMessage.value = "Verification submitted.";
  } catch (error: any) {
    modalError.value = errorMessage(error, "Could not submit verification.");
  } finally {
    uploadingVerification.value = false;
  }
};
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1>Merchant Profile</h1>
      <span class="pill">{{ profile?.status ?? "not submitted" }}</span>
    </header>

    <div class="profile-grid">
      <section class="profile-panel">
        <div class="profile-panel-head">
          <h2>Owner Account</h2>
          <button class="link-button" @click="openOwnerEdit">Edit</button>
        </div>
        <dl class="detail-list">
          <dt>Name</dt>
          <dd>{{ owner?.name ?? "Not set" }}</dd>
          <dt>Email</dt>
          <dd>{{ owner?.email ?? "Not set" }}</dd>
          <dt>Phone</dt>
          <dd>{{ owner?.phone ?? "Not set" }}</dd>
          <dt>Role</dt>
          <dd style="text-transform:capitalize;">{{ owner?.role ?? "merchant" }}</dd>
          <dt>Active</dt>
          <dd>{{ owner?.isActive === false ? "No" : "Yes" }}</dd>
          <dt>Created</dt>
          <dd>{{ owner?.createdAt ? formatLocalDateTime(owner.createdAt) : "Not set" }}</dd>
          <dt>Last Login</dt>
          <dd>{{ owner?.lastLoginAt ? formatLocalDateTime(owner.lastLoginAt) : "Not set" }}</dd>
        </dl>
      </section>

      <section class="profile-panel">
        <div class="profile-panel-head">
          <h2>Store info</h2>
          <div class="profile-panel-actions">
            <button v-if="canSubmitVerification" class="link-button" @click="openVerification">Verify</button>
            <button class="link-button" @click="openStoreEdit">Edit</button>
          </div>
        </div>
        <dl class="detail-list">
          <dt>Store</dt>
          <dd>{{ profile?.name ?? "Not set" }}</dd>
          <dt>Slug</dt>
          <dd>{{ profile?.slug ?? "Not set" }}</dd>
          <dt>Type</dt>
          <dd>{{ merchantTypeName }}</dd>
          <dt>Status</dt>
          <dd style="text-transform:capitalize;">{{ profile?.status ?? "not submitted" }}</dd>
          <dt>Verification</dt>
          <dd style="text-transform:capitalize;">{{ verificationStatus }}</dd>
          <dt>Allowed fulfillment methods</dt>
          <dd style="text-transform:capitalize;">{{ fulfillmentMethods }}</dd>
          <dt>Allowed currencies</dt>
          <dd>{{ profile?.currencies?.join(", ") || "Not set" }}</dd>
          <dt>Location{{ profile?.requiresBranches && branches.length !== 1 ? 's' : '' }}</dt>
          <dd>
            <div v-if="profile?.requiresBranches" class="branch-location-list">
              <article v-for="branch in branches" :key="branch._id" class="branch-location-item">
                <!-- <strong>{{ branch.name }}</strong> -->
                <!-- <span>{{ [branch.city, branch.area, branch.address].filter(Boolean).join(", ") || "Not set" }}</span> -->
                <!-- <small style="text-transform:capitalize;">{{ branch.fulfillmentMethods?.join(", ") || "No fulfillment methods" }}</small> -->
                <div>
                  <a v-if="mapsUrlFromLocation(branch.location)" class="link-button external"
                    :href="mapsUrlFromLocation(branch.location)" target="_blank" rel="noreferrer">
                    {{ branch.name }} - {{ [branch.city, branch.area, branch.address].filter(Boolean).join(", ") || "Not set" }}
                  </a>
                </div>
              </article>
              <span v-if="!branches.length">No branches</span>
            </div>
            <template v-else>
              <a v-if="storeMapsUrl" class="link-button external" :href="storeMapsUrl" target="_blank" rel="noreferrer">
                {{ storeLocation }}
              </a>
            </template>
          </dd>
          <dt>Approved</dt>
          <dd>{{ profile?.approvedAt ? formatLocalDateTime(profile.approvedAt) : "Not approved" }}</dd>
          <dt>Created</dt>
          <dd>{{ profile?.createdAt ? formatLocalDateTime(profile.createdAt) : "Not set" }}</dd>
        </dl>
      </section>

      <section class="profile-panel">
        <div class="profile-panel-head">
          <h2>Change Password</h2>
        </div>
        <form class="stack-form compact-profile-form" novalidate @submit.prevent="changePassword">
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
    </div>

    <p v-if="savedMessage" class="success">{{ savedMessage }}</p>

    <Transition name="sheet">
      <div v-if="showOwnerEdit" class="sheet-backdrop" @click.self="showOwnerEdit = false">
        <section class="bottom-sheet phone-dropdown-sheet">
          <header class="sheet-head">
            <h1>Edit Owner Account</h1>
            <button class="ghost dark" @click="showOwnerEdit = false">Close</button>
          </header>

          <form class="sheet-form" novalidate @submit.prevent="saveOwner">
            <div class="flex" style="margin-bottom:20px;">
              <div class="entitiesDiv">
                <div class="entity">
                  <label>Name</label>
                  <input v-model="ownerForm.name" placeholder="Owner name" />
                </div>
                <div class="entity">
                  <label>Email</label>
                  <input v-model="ownerForm.email" type="email" placeholder="owner@example.com" />
                </div>
                <div class="entity">
                  <label>Phone</label>
                  <PhoneInput v-model="ownerForm.phone" v-model:is-valid="ownerPhoneValid" />
                </div>
              </div>
            </div>

            <p v-if="modalError" class="error">{{ modalError }}</p>
            <div class="sheet-actions">
              <button type="button" class="ghost dark" @click="showOwnerEdit = false">Cancel</button>
              <button>Save</button>
            </div>
          </form>
        </section>
      </div>
    </Transition>

    <Transition name="sheet">
      <div v-if="showStoreEdit" class="sheet-backdrop" @click.self="showStoreEdit = false">
        <section class="bottom-sheet">
          <header class="sheet-head">
            <h1>Edit Store</h1>
            <button class="ghost dark" @click="showStoreEdit = false">Close</button>
          </header>

          <form class="sheet-form" novalidate @submit.prevent="saveStore">
            <div class="flex" style="margin-bottom:20px;">
              <div class="entitiesDiv">
                <div class="entity">
                  <label>Store Name</label>
                  <input :value="storeForm.name" placeholder="Store name" @input="updateStoreName" />
                </div>
                <div class="entity">
                  <label>Slug</label>
                  <input v-model="storeForm.slug" placeholder="store-slug" />
                </div>
                <template v-if="!profile?.requiresBranches">
                  <div class="variant-fields">
                    <label>Location</label>
                    <div style="flex: 1; display: flex;gap:10px;flex-direction: column;">
                      <div style="display:flex; gap:10px;">
                        <label style="flex:1">
                          <span style="display:block;margin-bottom:5px;">City</span>
                          <input v-model="storeForm.city" />
                        </label>
                        <label style="flex:1">
                          <span style="display:block;margin-bottom:5px;">Area</span>
                          <input v-model="storeForm.area" />
                        </label>
                        <label style="flex:1">
                          <span style="display:block;margin-bottom:5px;">Street</span>
                          <input v-model="storeForm.address" />
                        </label>
                      </div>
                      <div style="display:flex; gap:10px;">
                        <label style="flex:1">
                          <span style="display:block;margin-bottom:5px;">Longitude</span>
                          <input v-model.number="storeForm.longitude" type="number" step="any" />
                        </label>
                        <label style="flex:1">
                          <span style="display:block;margin-bottom:5px;">Latitude</span>
                          <input v-model.number="storeForm.latitude" type="number" step="any" />
                        </label>
                      </div>
                    </div>
                  </div>
                </template>
              </div>
            </div>

            <p v-if="modalError" class="error">{{ modalError }}</p>
            <div class="sheet-actions">
              <button type="button" class="ghost dark" @click="showStoreEdit = false">Cancel</button>
              <button>Save</button>
            </div>
          </form>
        </section>
      </div>
    </Transition>

    <Transition name="sheet">
      <div v-if="showVerification" class="sheet-backdrop" @click.self="showVerification = false">
        <section class="bottom-sheet">
          <header class="sheet-head">
            <h1>Verify Store</h1>
            <button class="ghost dark" @click="showVerification = false">Close</button>
          </header>

          <form class="sheet-form" novalidate @submit.prevent="submitVerification">
            <input ref="verificationInput" class="sr-only" type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple
              @change="selectVerificationFiles" />

            <button type="button" class="image-dropbox" :disabled="uploadingVerification"
              @click="verificationInput?.click()">
              <div>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#667085">
                  <path d="M5 20h14v-2H5v2zm7-18L5.33 8.67l1.41 1.41L11 5.83V16h2V5.83l4.26 4.25 1.41-1.41L12 2z" />
                </svg>
              </div>
              <span>
                <span class="title">{{ uploadingVerification ? "Uploading documents..." : "Choose verification documents"
                  }}</span>
                <span>PDF, JPG, or PNG</span>
              </span>
            </button>

            <div v-if="verificationFiles.length" class="group-grid-wrapper" style="padding:0;border:none;">
              <div v-for="(file, index) in verificationFiles" :key="fileKey(file)" class="group-option">
                <span class="group-option-main">
                  <strong>{{ file.name }}</strong>
                  <!-- <span v-if="uploadingVerification || verificationProgress[fileKey(file)]" class="upload-progress inline-progress"> -->
                  <span v-if="true" class="upload-progress inline-progress">
                    <small>{{ Math.ceil(file.size / 1024) }} KB</small>

                    <span v-if="uploadingVerification || verificationProgress[fileKey(file)]"
                      class="upload-progress-track">
                      <span :style="{ width: `${verificationProgress[fileKey(file)] ?? 0}%` }"></span>
                    </span>
                    <span v-if="uploadingVerification || verificationProgress[fileKey(file)]"
                      class="upload-progress-head">
                      <!-- <span>{{ uploadedVerificationFiles[fileKey(file)] ? "Uploaded" : "Uploading" }}</span> -->
                      <strong>{{ verificationProgress[fileKey(file)] ?? 0 }}%</strong>
                    </span>

                  </span>
                </span>
                <button v-if="!uploadedVerificationFiles[fileKey(file)]" type="button"
                  class=" danger-link uploadFileRemoveBtn" :disabled="uploadingVerification"
                  @click="removeVerificationFile(index)"></button>
                <span v-if="uploadedVerificationFiles[fileKey(file)]" class="group-option-check"
                  style="opacity:1"></span>
              </div>
            </div>

            <p v-if="modalError" class="error">{{ modalError }}</p>

            <div class="sheet-actions">
              <button type="button" class="ghost dark" @click="showVerification = false">Cancel</button>
              <button :disabled="uploadingVerification">{{ uploadingVerification ? "Submitting..." : "Submit"
              }}</button>
            </div>
          </form>
        </section>
      </div>
    </Transition>
  </section>
</template>
