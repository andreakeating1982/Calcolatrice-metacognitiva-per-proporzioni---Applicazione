import { createFileRoute } from '@tanstack/react-router';
import { EquationClone } from '@/components/EquationClone';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Calcolatrice metacognitiva per proporzioni' },
      {
        name: 'description',
        content:
          'Calcolatrice metacognitiva accessibile passo dopo passo per proporzioni e problemi semplici, pensata per BES, DSA e disabilità intellettiva.',
      },
    ],
  }),
  component: EquationClone,
});
