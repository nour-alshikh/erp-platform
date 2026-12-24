<?php

namespace App\Base;

use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Routing\Controller;

abstract class BaseController extends Controller
{
    use AuthorizesRequests;

    protected function success(mixed $data = null, int $status = 200): \Illuminate\Http\JsonResponse
    {
        return response()->json(['data' => $data], $status);
    }

    /** A page of a list, with the pagination meta next to the data. */
    protected function paginated(string $resource, LengthAwarePaginator $page): \Illuminate\Http\JsonResponse
    {
        return $resource::collection($page)->response();
    }

    protected function created(mixed $data): \Illuminate\Http\JsonResponse
    {
        return $this->success($data, 201);
    }

    protected function noContent(): \Illuminate\Http\JsonResponse
    {
        return response()->json(null, 204);
    }
}
