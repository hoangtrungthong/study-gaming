<script setup lang="ts">
import type { Deck, Level } from '@study/content';
import type { LevelResult } from '../result';
import LetterChoiceView from '../find/LetterChoiceView.vue';

// Tìm Chữ: nghe "Find B!", chạm đúng chữ (alphabet design §7.2).
defineProps<{ deck: Deck; level: Level }>();
defineEmits<{ exit: []; finish: [result: LevelResult] }>();
</script>

<template>
  <LetterChoiceView :deck="deck" :level="level" mode="find" @exit="$emit('exit')" @finish="$emit('finish', $event)" />
</template>
