<?php

namespace App\Modules\POS\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Z-report: everything that happened in one session, and whether the drawer matches it. */
class PosSessionReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['session' => new PosSessionResource($this->resource['session'])] + $this->resource;
    }
}
