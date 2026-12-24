<?php

namespace App\Modules\Documents\Services;

use App\Modules\Documents\Models\DocumentFile;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use App\Modules\Settings\Services\CompanyService;
use Illuminate\Support\Facades\File;
use Mpdf\Mpdf;

/** Turns a document into a PDF. mPDF is used because it joins Arabic letters and writes right to left. */
class PdfRenderer
{
    public function __construct(
        private readonly DocumentContent $content,
        private readonly CompanyRepositoryInterface $companies,
    ) {}

    /** @return array{name: string, content: string} */
    public function render(DocumentFile $file): array
    {
        $company  = $this->companies->findOrFail($file->company_id);
        $document = $this->content->of($file, $company);
        $rtl      = $file->locale === 'ar';

        $pdf = new Mpdf([
            'mode'             => 'utf-8',
            'format'           => 'A4',
            'tempDir'          => $this->tempDir(),
            'default_font'     => 'dejavusans',
            'autoScriptToLang' => true,
            'autoLangToFont'   => true,
            'margin_left'      => 14, 'margin_right' => 14, 'margin_top' => 14, 'margin_bottom' => 18, 'margin_footer' => 8,
        ]);
        $pdf->SetDirectionality($rtl ? 'rtl' : 'ltr');
        $pdf->SetTitle($document['title'].' '.$document['number']);
        $pdf->SetAuthor($company->name);
        $pdf->WriteHTML(view('pdf.document', $document + [
            'company' => $company, 'logo' => CompanyService::logoData($company), 'rtl' => $rtl,
            'taxNumber' => DocumentContent::code($company->tax_number),
        ])->render());

        return [
            'name'    => preg_replace('/[^\p{L}\p{N}._-]+/u', '-', $document['file']).'.pdf',
            'content' => $pdf->OutputBinaryData(),
        ];
    }

    private function tempDir(): string
    {
        File::ensureDirectoryExists($path = storage_path('framework/cache/mpdf'));

        return $path;
    }
}
