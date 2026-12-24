<?php

namespace App\Modules\Notifications\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** The screen writes the text from `type` and `data`, so it follows the language chosen there. */
class NotificationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'key'  => $this['key'],
            'type' => $this['type'],
            'data' => $this['data'],
            'read' => $this['read'],
        ];
    }
}
