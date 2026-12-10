<script setup lang="ts">
import type { Deck, Level } from '@study/content';
import type { LevelResult } from '../result';
import LetterChoiceView from '../find/LetterChoiceView.vue';

// Chữ và Hình: thấy chữ to, nghe "B is for ball", chạm đúng hình (alphabet design §7.3).
defineProps<{ deck: Deck; level: Level }>();
defineEmits<{ exit: []; finish: [result: LevelResult] }>();
</script>

<template>
  <LetterChoiceView
    :deck="deck"
    :level="level"
    mode="picture"
    @exit="$emit('exit')"
    @finish="$emit('finish', $event)"
  />
</template>
