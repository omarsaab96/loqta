<script setup lang="ts">
import { ref, watch } from "vue";
import { VueTelInput, type PhoneObject } from "vue-tel-input";
import "vue-tel-input/vue-tel-input.css";

const props = defineProps<{
  modelValue: string;
  isValid?: boolean;
  required?: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
  "update:isValid": [value: boolean];
}>();

const touched = ref(false);
const focused = ref(false);
const localValue = ref(props.modelValue ?? "");
const currentValid = ref(!props.required);
const lastPhoneObject = ref<PhoneObject | null>(null);
const skipNextModelSync = ref(false);
const normalizePhone = (phoneObject: PhoneObject, fallback = props.modelValue) => {
  if (phoneObject.country?.dialCode && phoneObject.nationalNumber) {
    return `+${phoneObject.country.dialCode}${String(phoneObject.nationalNumber).replace(/\D/g, "")}`;
  }
  const value = phoneObject.number || phoneObject.formatted || fallback;
  return value ? `+${String(value).replace(/\D/g, "")}` : "";
};

const emitPhoneValue = (phoneObject: PhoneObject, fallback: string) => {
  if (currentValid.value && fallback) {
    skipNextModelSync.value = true;
    emit("update:modelValue", normalizePhone(phoneObject, fallback));
  } else {
    emit("update:modelValue", fallback);
  }
};

const onValidate = (phoneObject: PhoneObject) => {
  lastPhoneObject.value = phoneObject;
  const hasValue = Boolean(localValue.value);
  currentValid.value = hasValue ? Boolean(phoneObject.valid || phoneObject.isValid) : !props.required;
  emit("update:isValid", currentValid.value);
  if (!touched.value && phoneObject.nationalNumber) localValue.value = phoneObject.nationalNumber;
  if (hasValue) emitPhoneValue(phoneObject, localValue.value);
};

const onInput = (number: string, phoneObject: PhoneObject) => {
  touched.value = true;
  lastPhoneObject.value = phoneObject;
  localValue.value = number;
  currentValid.value = number ? Boolean(phoneObject.valid || phoneObject.isValid) : !props.required;
  emitPhoneValue(phoneObject, number);
  emit("update:isValid", currentValid.value);
};

const onFocus = () => {
  focused.value = true;
};

const onBlur = () => {
  focused.value = false;
  if (currentValid.value && localValue.value && lastPhoneObject.value) {
    skipNextModelSync.value = true;
    emit("update:modelValue", normalizePhone(lastPhoneObject.value, localValue.value));
  }
};

watch(
  () => props.modelValue,
  (value) => {
    if (skipNextModelSync.value) {
      skipNextModelSync.value = false;
      return;
    }
    if (!focused.value && (value ?? "") !== localValue.value) localValue.value = value ?? "";
  }
);
</script>

<template>
  <div class="phone-input">
    <VueTelInput
      :model-value="localValue"
      default-country="LB"
      :auto-default-country="false"
      mode="national"
      :auto-format="false"
      :valid-characters-only="true"
      :dropdown-options="{
        showFlags: true,
        showDialCodeInList: true,
        showDialCodeInSelection: true,
        showSearchBox: true
      }"
      :input-options="{
        placeholder: 'Phone number',
        inputmode: 'numeric'
      }"
      @on-input="onInput"
      @validate="onValidate"
      @focus="onFocus"
      @blur="onBlur"
    />
  </div>
</template>
