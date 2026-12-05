import { expect, test } from '@playwright/test';
import path from 'node:path';

test('uploads a waste photo, analyzes it, and displays material prediction and probabilities', async ({
  page,
}) => {
  await page.goto('/');

  // Upload one of the sample JPEG photos via the hidden file input
  const samplePath = path.resolve(
    process.cwd(),
    'src/assets/images/sample_cardboard_box_1795936638036.jpg'
  );
  await page.getByTestId('file-upload-input').setInputFiles(samplePath);

  // Preview should appear with Analyze button enabled
  const analyzeBtn = page.getByTestId('analyze-button');
  await expect(analyzeBtn).toBeVisible();
  await analyzeBtn.click();

  // Wait for results panel
  const resultCard = page.getByTestId('classification-result');
  await expect(resultCard).toBeVisible({ timeout: 15_000 });

  // Predicted class and confidence percentage must be shown
  await expect(page.getByTestId('predicted-class')).toContainText(
    /Cardboard|Glass|Metal|Paper|Plastic|Trash/i
  );
  await expect(page.getByTestId('confidence-percent')).toContainText(/%$/);

  // Top 3 probability bars must render 3 items
  await expect(page.getByTestId('top3-chart').locator('li')).toHaveCount(3);

  // Either a disposal tip (>=60%) or the low-confidence banner (<60%) must be visible
  const tipVisible = await page.getByTestId('disposal-tip').isVisible();
  const lowConfVisible = await page.getByTestId('low-confidence-banner').isVisible();
  expect(tipVisible || lowConfVisible).toBe(true);
});
