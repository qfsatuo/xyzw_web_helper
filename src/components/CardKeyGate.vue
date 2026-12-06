<template>
  <div class="card-key-gate">
    <div class="card-key-dialog">
      <h1>咸鱼之王 Web 助手</h1>
      <p class="tip">首次使用请输入卡密激活，激活后本机自动记住。</p>
      <NInput
        v-model:value="key"
        placeholder="XYZW-XXXX-XXXX-XXXX"
        :disabled="checking"
        show-password-on="click"
        @keyup.enter="submit"
      />
      <NButton
        type="primary"
        block
        :loading="checking"
        :disabled="!key.trim()"
        @click="submit"
      >
        激活并进入
      </NButton>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="device">
        <span>本机设备码</span>
        <code>{{ device }}</code>
        <button class="copy" type="button" @click="copyDevice">
          {{ copied ? "已复制" : "复制" }}
        </button>
      </div>
      <p class="hint">把设备码发给管理员生成绑定卡密，卡密只能在本机使用。</p>
    </div>
  </div>
</template>

<script setup>
import { NButton, NInput } from "naive-ui";
import { onMounted, ref } from "vue";
import { deviceId, saveCardKey, savedCardKey, verifyCardKey } from "@/utils/cardKey";

const emit = defineEmits(["unlocked"]);
const key = ref(savedCardKey());
const checking = ref(false);
const error = ref("");
const device = deviceId();
const copied = ref(false);

async function copyDevice() {
  try {
    await navigator.clipboard.writeText(device);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  } catch {
    copied.value = false;
  }
}

async function submit() {
  const value = key.value.trim();
  if (!value || checking.value) return;
  checking.value = true;
  error.value = "";
  try {
    const result = await verifyCardKey(value);
    saveCardKey(value);
    emit("unlocked", result);
  } catch (err) {
    error.value = err.message || "卡密无效";
  } finally {
    checking.value = false;
  }
}

onMounted(() => {
  if (key.value) submit();
});
</script>

<style scoped>
.card-key-gate {
  position: fixed;
  inset: 0;
  z-index: 20000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #0f1116;
}
.card-key-dialog {
  width: min(92vw, 420px);
  padding: 32px 28px;
  border-radius: 16px;
  background: #171a22;
  border: 1px solid #262b36;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
h1 {
  margin: 0;
  font-size: 20px;
  color: #f2f4f8;
  text-align: center;
}
.tip,
.hint {
  margin: 0;
  font-size: 13px;
  color: #8b93a3;
  text-align: center;
}
.error {
  margin: 0;
  font-size: 13px;
  color: #ef5350;
  text-align: center;
}
.device {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #0f1116;
  border: 1px solid #262b36;
  font-size: 12px;
  color: #8b93a3;
}
.device code {
  color: #cdd5e3;
  letter-spacing: 0.5px;
  font-family: ui-monospace, Menlo, monospace;
}
.device .copy {
  margin-left: auto;
  background: #232838;
  color: #cdd5e3;
  border: 0;
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}
</style>
