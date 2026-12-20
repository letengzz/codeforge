import { defineComponent, h } from 'vue';
import type { PropType } from 'vue';

export type CodeForgeBrandSize = 'small' | 'medium' | 'large';

export const CodeForgeBrand = defineComponent({
  name: 'CodeForgeBrand',
  props: {
    size: {
      type: String as PropType<CodeForgeBrandSize>,
      default: 'medium',
    },
  },
  setup(props) {
    return () =>
      h('span', { class: ['codeforge-brand', `codeforge-brand--${props.size}`] }, [
        h('span', { class: 'codeforge-brand__mark' }, 'CF'),
        h('span', { class: 'codeforge-brand__name' }, 'CodeForge'),
      ]);
  },
});
