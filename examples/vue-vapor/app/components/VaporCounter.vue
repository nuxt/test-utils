<script setup lang="ts" vapor>
const props = withDefaults(defineProps<{ label?: string }>(), {
  label: 'counter',
})
const emit = defineEmits<{ increment: [count: number] }>()
const count = ref(0)

function increment() {
  count.value++
  emit('increment', count.value)
}

defineExpose({
  count,
  increment,
})
</script>

<template>
  <div data-testid="vapor-counter">
    <span data-testid="vapor-counter-label">{{ props.label ?? 'counter' }}</span>
    <button
      data-testid="vapor-counter-button"
      @click="increment"
    >
      count is {{ count }}
    </button>
  </div>
</template>
