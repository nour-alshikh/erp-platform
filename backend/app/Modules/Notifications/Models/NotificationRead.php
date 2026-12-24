<?php

namespace App\Modules\Notifications\Models;

use App\Models\BaseModel;

/** An alert a user has already seen. */
class NotificationRead extends BaseModel
{
    protected $fillable = ['company_id', 'user_id', 'key'];
}
